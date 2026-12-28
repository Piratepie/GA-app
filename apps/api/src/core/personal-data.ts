import type { AppConfiguration, Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { AppDeps } from '../types.js';
import { fullName } from './db/users.js';
import { conflict } from './errors.js';
import { queueEmails, webUrl } from './mail/notifications.js';
import { findAdministrators } from './permissions/administrators.js';

const DAY_MS = 24 * 60 * 60_000;
const NOTICE_DAYS = 30;
const POSTPONE_MONTHS = 3;
/** Around an assembly nothing goes, because people still work with it. */
const QUIET_DAYS_BEFORE_EVENT = 14;
const QUIET_DAYS_AFTER_EVENT = 90;

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
const addMonths = (date: Date, months: number) => {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
};

type Periods = Pick<AppConfiguration, 'personalDataRetentionMonths' | 'voterAddressMonths'>;

/**
 * All personal data that goes by itself, and when. Votes, results, proposals, decisions, published
 * voting weights, topics, questions and answers are never in this list.
 */
function findOld(periods: Periods, now: Date) {
  const cutoff = addMonths(now, -periods.personalDataRetentionMonths);
  const addressCutoff = addMonths(now, -periods.voterAddressMonths);
  /** A roll that never opened counts from the last change. */
  const endedBefore = (date: Date): Prisma.VotingSessionWhereInput => ({
    OR: [{ endsAt: { lt: date } }, { endsAt: null, updatedAt: { lt: date } }],
  });
  return {
    applications: {
      opportunity: {
        OR: [
          { closedAt: { lt: cutoff } },
          { willCloseAt: { lt: cutoff } },
          { archivedAt: { lt: cutoff } },
        ],
      },
    } satisfies Prisma.ApplicationWhereInput,
    voterAddresses: {
      session: endedBefore(addressCutoff),
      OR: [{ ipAddress: { not: null } }, { userAgent: { not: null } }],
    } satisfies Prisma.VotingTicketWhereInput,
    voterEmails: {
      session: endedBefore(cutoff),
      holderEmail: { not: null },
    } satisfies Prisma.VotingTicketWhereInput,
    delegations: {
      OR: [
        { event: { startsOn: { lt: cutoff } } },
        { event: { startsOn: null }, updatedAt: { lt: cutoff } },
      ],
    } satisfies Prisma.DelegationWhereInput,
    speakerRequests: { requestedAt: { lt: cutoff } } satisfies Prisma.SpeakerRequestWhereInput,
    motions: { createdAt: { lt: cutoff } } satisfies Prisma.MotionWhereInput,
    agendaAmendments: { createdAt: { lt: cutoff } } satisfies Prisma.AgendaAmendmentWhereInput,
  };
}

const TEXTS = {
  applications: ['application', 'applications'],
  voterAddresses: ['IP address of a voter', 'IP addresses of voters'],
  voterEmails: ['e-mail address in a voter list', 'e-mail addresses in voter lists'],
  delegations: ['registration of delegates', 'registrations of delegates'],
  speakerRequests: ["entry in a speakers' list", "entries in speakers' lists"],
  motions: ['point of order', 'points of order'],
  agendaAmendments: ['amendment to an agenda', 'amendments to an agenda'],
} as const;
export type OldPersonalData = Record<keyof typeof TEXTS, number>;

const NOTHING: OldPersonalData = {
  applications: 0,
  voterAddresses: 0,
  voterEmails: 0,
  delegations: 0,
  speakerRequests: 0,
  motions: 0,
  agendaAmendments: 0,
};

/** "2 applications, 1 point of order", or empty when there is nothing. */
function describe(old: OldPersonalData): string {
  return (Object.keys(TEXTS) as (keyof typeof TEXTS)[])
    .filter((kind) => old[kind] > 0)
    .map((kind) => `${old[kind]} ${TEXTS[kind][old[kind] === 1 ? 0 : 1]}`)
    .join(', ');
}

type Deps = Pick<AppDeps, 'prisma' | 'jobs' | 'logger' | 'env' | 'notifier' | 'activity'>;

/** Deletes old personal data by itself, but never by surprise. */
export class PersonalDataKeeper {
  constructor(private readonly deps: Deps) {}

  /** Runs every night. Tells administrators first, and deletes from the day they were told. */
  async run(now: Date): Promise<OldPersonalData> {
    const { prisma } = this.deps;
    const config = await prisma.appConfiguration.findUnique({ where: { id: 1 } });
    if (!config) return NOTHING;
    if (!config.personalDataNoticeSentAt) {
      await this.announce(config, now);
      return NOTHING;
    }
    const from = config.personalDataDeletionFrom;
    if (!from || now < from || (await isNearEvent(prisma, now))) return NOTHING;

    const deleted = await deleteOld(prisma, config, now);
    const label = describe(deleted);
    if (label) {
      await this.deps.activity.record({
        action: 'settings.oldDataDeleted',
        actorKind: 'SYSTEM',
        details: { label },
      });
    }
    return deleted;
  }

  private async announce(config: AppConfiguration, now: Date): Promise<void> {
    const { prisma, notifier } = this.deps;
    const planned = config.personalDataDeletionFrom;
    if (planned && addDays(planned, -NOTICE_DAYS) > now) return;
    const earliest = addDays(now, NOTICE_DAYS);
    const from = planned && planned > earliest ? planned : earliest;
    const detail = describe(await countOld(prisma, config, from));
    if (!detail) return;

    const administrators = await prisma.user.findMany({
      where: { id: { in: await findAdministrators(prisma) } },
      select: { id: true, email: true, firstName: true, lastName: true, preferredLocale: true },
    });
    const title = new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'long',
      timeZone: config.timezone,
    }).format(from);
    const path = '/configurations?tab=privacy';
    await notifier.notify(
      { event: 'data.deletion', target: { type: 'settings', id: 'personal-data' }, title, path },
      administrators.map(({ id }) => id),
    );
    await queueEmails(
      this.deps,
      administrators
        .filter(({ email }) => email !== '')
        .map((admin) => ({
          to: admin.email,
          templateKey: 'notify-data-deletion' as const,
          ...(admin.preferredLocale ? { locale: admin.preferredLocale } : {}),
          variables: { user: fullName(admin), title, detail, url: webUrl(this.deps, path) },
        })),
    );
    // Last, so that a crash in between leads to a second e-mail and not to a deletion without one.
    await prisma.appConfiguration.update({
      where: { id: 1 },
      data: { personalDataDeletionFrom: from, personalDataNoticeSentAt: now },
    });
  }

  /** Administrators hear again 30 days before the new date. */
  async postpone(now = new Date()): Promise<void> {
    const { prisma } = this.deps;
    const config = await prisma.appConfiguration.findUnique({ where: { id: 1 } });
    const from = config?.personalDataDeletionFrom;
    if (!from) throw conflict('NOTHING_TO_POSTPONE', 'No deletion is planned');
    await prisma.appConfiguration.update({
      where: { id: 1 },
      data: {
        personalDataDeletionFrom: addMonths(from > now ? from : now, POSTPONE_MONTHS),
        personalDataNoticeSentAt: null,
      },
    });
  }
}

/** Around an assembly the app deletes nothing that people could still work with. */
export async function isNearEvent(prisma: PrismaClient, now: Date): Promise<boolean> {
  const event = await prisma.gaEvent.findFirst({
    where: {
      startsOn: {
        gte: addDays(now, -QUIET_DAYS_AFTER_EVENT),
        lte: addDays(now, QUIET_DAYS_BEFORE_EVENT),
      },
    },
    select: { id: true },
  });
  return event !== null;
}

async function countOld(
  prisma: PrismaClient,
  periods: Periods,
  now: Date,
): Promise<OldPersonalData> {
  const old = findOld(periods, now);
  const [
    applications,
    voterAddresses,
    voterEmails,
    delegations,
    speakerRequests,
    motions,
    agendaAmendments,
  ] = await Promise.all([
    prisma.application.count({ where: old.applications }),
    prisma.votingTicket.count({ where: old.voterAddresses }),
    prisma.votingTicket.count({ where: old.voterEmails }),
    prisma.delegation.count({ where: old.delegations }),
    prisma.speakerRequest.count({ where: old.speakerRequests }),
    prisma.motion.count({ where: old.motions }),
    prisma.agendaAmendment.count({ where: old.agendaAmendments }),
  ]);
  return {
    applications,
    voterAddresses,
    voterEmails,
    delegations,
    speakerRequests,
    motions,
    agendaAmendments,
  };
}

/** The files of applications and delegations follow with the unused files. */
async function deleteOld(
  prisma: PrismaClient,
  periods: Periods,
  now: Date,
): Promise<OldPersonalData> {
  const old = findOld(periods, now);
  const [
    applications,
    voterAddresses,
    voterEmails,
    delegations,
    speakerRequests,
    motions,
    agendaAmendments,
  ] = await prisma.$transaction([
    prisma.application.deleteMany({ where: old.applications }),
    prisma.votingTicket.updateMany({
      where: old.voterAddresses,
      data: { ipAddress: null, userAgent: null },
    }),
    prisma.votingTicket.updateMany({ where: old.voterEmails, data: { holderEmail: null } }),
    prisma.delegation.deleteMany({ where: old.delegations }),
    prisma.speakerRequest.deleteMany({ where: old.speakerRequests }),
    prisma.motion.deleteMany({ where: old.motions }),
    prisma.agendaAmendment.deleteMany({ where: old.agendaAmendments }),
  ]);
  return {
    applications: applications.count,
    voterAddresses: voterAddresses.count,
    voterEmails: voterEmails.count,
    delegations: delegations.count,
    speakerRequests: speakerRequests.count,
    motions: motions.count,
    agendaAmendments: agendaAmendments.count,
  };
}
