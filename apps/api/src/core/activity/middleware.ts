import type { ActivityActorKind, ActivityChange, ActivityDetails } from '@ga-app/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import type { AppDeps, AppEnv } from '../../types.js';
import type { CurrentUser } from '../permissions/effective.js';
import { getMiddlewarePolicy, type RoutePolicyName } from '../permissions/policies.js';
import { changesBetween } from './diff.js';
import type { NewActivity } from './log.js';
import { ACTIVITY_RULES, type ActivityRule, NOT_LOGGED } from './rules.js';
import * as load from './snapshots.js';

const API_PREFIX = '/api/v1';
const VIEW_INTERVAL_MS = 60 * 60_000;
/** Who may do what is kept apart from the other settings, although they are saved together. */
const SAVES_ACCESS_TOO = 'PATCH /configurations';

const ELEVATED_POLICIES: readonly (RoutePolicyName | null)[] = [
  'admin',
  'permission',
  'sessionPermission',
  'opportunityEditor',
];

/** Whether somebody acted as more than an ordinary member. */
export function actorKindOf(
  user: Pick<CurrentUser, 'isAdmin'> & { permissions: { size: number } },
  isElevatedRoute = false,
): ActivityActorKind {
  if (user.isAdmin) return 'ADMIN';
  return isElevatedRoute || user.permissions.size > 0 ? 'ROLE' : 'MEMBER';
}

interface CurrentRoute {
  /** For example `PUT /topics/:id` */
  key: string;
  params: Record<string, string>;
  isElevated: boolean;
}

function currentRoute(c: Context<AppEnv>): CurrentRoute | null {
  const routes = matchedRoutes(c).filter((route) => route.method === c.req.method);
  const path = routes[0]?.path;
  if (!path) return null;
  const values = c.req.path.split('/');
  const params: Record<string, string> = {};
  path.split('/').forEach((part, index) => {
    if (part.startsWith(':')) params[part.slice(1)] = decode(values[index] ?? '');
  });
  const policy = routes.map((route) => getMiddlewarePolicy(route.handler)).find(Boolean) ?? null;
  return {
    key: `${c.req.method} ${path.replace(API_PREFIX, '')}`,
    params,
    isElevated: ELEVATED_POLICIES.includes(policy),
  };
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Who it is about, plus whoever was added to or taken off a list. */
function peopleInvolved(
  before: load.Snapshot | null,
  after: load.Snapshot | null,
  changes: readonly ActivityChange[],
): string[] {
  const lists = changes.flatMap((change) => [...(change.added ?? []), ...(change.removed ?? [])]);
  const mentioned = new Set(lists.flatMap((text) => text.split(/[\s,()]+/)));
  const mayMention = [...(before?.mayMention ?? []), ...(after?.mayMention ?? [])];
  return [
    ...new Set([
      ...(before?.people ?? []),
      ...(after?.people ?? []),
      ...mayMention.filter((id) => mentioned.has(id)),
    ]),
  ];
}

function toDetails(
  label: string | undefined,
  before: load.Snapshot | null,
  after: load.Snapshot | null,
  isView: boolean,
  person: string | undefined,
): ActivityDetails {
  if (isView) {
    return { ...(label ? { label } : {}), ...(before?.people ? { people: before.people } : {}) };
  }
  const changes = changesBetween(before?.values ?? null, after?.values ?? null);
  const people = [...peopleInvolved(before, after, changes), ...(person ? [person] : [])];
  return {
    ...(label ? { label } : {}),
    ...(people.length > 0 ? { people } : {}),
    ...(changes.length > 0 ? { changes } : {}),
  };
}

/**
 * Writes down what signed-in people do, for all routes in one place. It runs around the route:
 * it looks at the thing before and after, and only records what succeeded.
 */
export function activityMiddleware(deps: AppDeps): MiddlewareHandler<AppEnv> {
  const { prisma, activity, logger } = deps;

  /** A problem with the log must never stop somebody from doing their work. */
  const lookUp = async (loader: load.Loader | undefined, id: string | undefined) => {
    if (!loader || id === undefined) return null;
    try {
      return await loader(prisma, id);
    } catch (err) {
      logger.error({ err }, 'Could not look something up for the activity log');
      return null;
    }
  };

  const recordView = async (rule: ActivityRule, entry: NewActivity) => {
    const since = new Date(Date.now() - VIEW_INTERVAL_MS);
    if (rule.isExport || !(await activity.hasEntrySince(entry, since)))
      await activity.record(entry);
  };

  return async (c, next) => {
    const user = c.get('user');
    const route = user ? currentRoute(c) : null;
    if (!user || !route) return next();

    const { key, params, isElevated } = route;
    const rule = ACTIVITY_RULES[key];
    if (!rule) {
      await next();
      const isRead = c.req.method === 'GET' || c.req.method === 'HEAD';
      // Somebody forgot to describe a new route. For members it stays out, in case it is secret.
      if (!isRead && isElevated && !(key in NOT_LOGGED) && c.res.ok) {
        await activity.record({
          action: 'other.action',
          actorKind: actorKindOf(user, true),
          actorId: user.id,
          details: { label: key },
        });
      }
      return;
    }

    const isNew = rule.idFrom === 'answer';
    const id = params[rule.idFrom];
    const savesAccess = key === SAVES_ACCESS_TOO;
    // The settings and whole lists have no id, but are always there.
    const isWithoutId = savesAccess || rule.idFrom === '';
    const lookUpId = isWithoutId ? '' : id;
    const before = await lookUp(rule.load, lookUpId);
    const accessBefore = savesAccess ? await lookUp(load.access, '') : null;

    await next();
    if (!c.res.ok) return;

    const answer = rule.readsAnswer ? await readAnswer(c.res) : {};
    const targetId = isNew ? (typeof answer.id === 'string' ? answer.id : undefined) : id;
    const after = rule.isView ? null : await lookUp(rule.load, isWithoutId ? '' : targetId);
    if (rule.skip?.({ user, before, after, answer })) return;

    const who = { actorKind: actorKindOf(user, isElevated || rule.isView), actorId: user.id };
    const person = rule.person ? params[rule.person] : undefined;
    const snapshot = after ?? before;
    const label = rule.load ? snapshot?.label : targetId;
    const details = toDetails(label, before, after, rule.isView, person);
    const entry: NewActivity = {
      ...who,
      action: (snapshot?.kind && rule.byKind?.[snapshot.kind]) ?? rule.action,
      targetId: targetId ?? null,
      details,
    };
    if (rule.isView) return recordView(rule, entry);
    if (!savesAccess) return activity.record(entry);

    const accessAfter = await lookUp(load.access, '');
    const accessChanges = changesBetween(accessBefore?.values ?? null, accessAfter?.values ?? null);
    if (accessChanges.length > 0) {
      const people = accessChanges.flatMap((change) => [
        ...(change.added ?? []),
        ...(change.removed ?? []),
      ]);
      await activity.record({
        ...who,
        action: 'access.changed',
        details: { people: [...new Set(people)], changes: accessChanges },
      });
    }
    // Saving without changing anything is not worth a line.
    if (details.changes) await activity.record(entry);
  };
}

async function readAnswer(response: Response): Promise<Record<string, unknown>> {
  try {
    const answer: unknown = await response.clone().json();
    return typeof answer === 'object' && answer !== null ? { ...answer } : {};
  } catch {
    return {};
  }
}
