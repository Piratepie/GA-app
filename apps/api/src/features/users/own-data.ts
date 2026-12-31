import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

const topic = { select: { name: true } };
const event = { select: { name: true } };
const session = { select: { name: true, startsAt: true, endsAt: true } };
const ticketChange = {
  changedAt: true,
  reason: true,
  ticket: { select: { label: true, session } },
};

/**
 * Everything about one person, in their own words or about them, without names or texts of others. A new
 * relation of User belongs here too, unless it only says what somebody did for the organisation.
 */
const OWN_DATA = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  roles: true,
  sectionCode: true,
  section: true,
  country: true,
  avatarUrl: true,
  oauthSubject: true,
  isAdmin: true,
  bannedAt: true,
  emailNotificationsEnabled: true,
  mutedNotifications: true,
  preferredLocale: true,
  lastLoginAt: true,
  createdAt: true,
  removalNoticeSentAt: true,
  sessions: {
    select: {
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
    },
  },
  permissionRoles: { select: { role: { select: { name: true } } } },
  coordinatedRegions: { select: { region: { select: { name: true } } } },
  ownedMediaFiles: {
    select: { originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
  },
  topicSubjects: {
    select: { name: true, section: true, country: true, email: true, topic },
  },
  posts: {
    select: {
      kind: true,
      isProcedural: true,
      summary: true,
      text: true,
      isAnonymous: true,
      createdAt: true,
      updatedAt: true,
      topic,
      // The question that somebody answered
      parent: { select: { summary: true } },
    },
  },
  // What somebody else wrote is their data, so only where it was
  reactions: { select: { createdAt: true, post: { select: { kind: true, topic } } } },
  userDrafts: { select: { type: true, summary: true, text: true, updatedAt: true } },
  managedOpportunities: { select: { opportunity: { select: { name: true } } } },
  applications: {
    select: {
      motivation: true,
      status: true,
      approvedAt: true,
      rejectedAt: true,
      reviewMessage: true,
      createdAt: true,
      updatedAt: true,
      opportunity: { select: { name: true } },
      attachments: {
        select: { expectedAttachmentName: true, mediaFile: { select: { originalName: true } } },
      },
    },
  },
  scrutineerSessions: { select: { session } },
  helperSessions: { select: { role: { select: { name: true } }, session } },
  // Only until such a vote opens
  plannedVotes: { select: { name: true, willStartAt: true, willEndAt: true } },
  // How somebody voted in a secret vote is not known, so it cannot be here
  heldTickets: {
    select: {
      voterIdentifier: true,
      label: true,
      weight: true,
      holderEmail: true,
      signedInAt: true,
      votedAt: true,
      presentAt: true,
      ipAddress: true,
      userAgent: true,
      session,
      publicChoices: {
        select: { ballot: { select: { text: true } }, option: { select: { label: true } } },
      },
    },
  },
  previousHolderChanges: { select: ticketChange },
  newHolderChanges: { select: ticketChange },
  userBadges: { select: { earnedAt: true, badge: { select: { name: true } } } },
  agendaAmendments: {
    select: {
      itemTitle: true,
      text: true,
      status: true,
      answer: true,
      answeredAt: true,
      createdAt: true,
      event,
    },
  },
  proposals: {
    select: {
      kind: true,
      title: true,
      rationale: true,
      currentText: true,
      proposedText: true,
      proposerName: true,
      status: true,
      reviewNote: true,
      submittedAt: true,
      event,
    },
  },
  delegations: {
    select: {
      delegation: {
        select: {
          status: true,
          submittedAt: true,
          event,
          organisation: { select: { name: true } },
        },
      },
    },
  },
  votingDelegations: { select: { event, organisation: { select: { name: true } } } },
  proxies: { select: { event, organisation: { select: { name: true } } } },
  submittedDelegations: {
    select: { submittedAt: true, event, organisation: { select: { name: true } } },
  },
  signedDelegations: {
    select: { signedAt: true, event, organisation: { select: { name: true } } },
  },
  answeredProxies: {
    select: {
      proxyAnswer: true,
      proxyAnsweredAt: true,
      event,
      organisation: { select: { name: true } },
    },
  },
  follows: { select: { targetType: true, targetId: true, createdAt: true } },
  notifications: { select: { event: true, title: true, createdAt: true, readAt: true } },
  pushDevices: { select: { endpoint: true, createdAt: true } },
  calendarSubscription: { select: { createdAt: true } },
} satisfies Prisma.UserSelect;

export async function readOwnData(prisma: PrismaClient, userId: string, now = new Date()) {
  const [account, activity] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: OWN_DATA }),
    prisma.activityLogEntry.findMany({
      where: { actorId: userId },
      orderBy: { seq: 'asc' },
      select: { at: true, action: true },
    }),
  ]);
  return { downloadedAt: now, ...account, activity };
}
