import type { ModuleKey } from '@ga-app/shared';
import { createRoute, type RouteConfig } from '@hono/zod-openapi';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../types.js';
import { requireModuleEnabled } from '../modules/registry.js';

export const ROUTE_POLICY_SYMBOL = Symbol.for('ga-app.routePolicy');

export type RoutePolicyName =
  | 'public'
  | 'auth'
  | 'admin'
  | 'dashboardManager'
  | 'opportunitiesManager'
  | 'opportunityEditor'
  | 'sessionManager'
  | 'notBanned'
  | 'guestCode';

interface TaggedPolicyMeta {
  policy: RoutePolicyName;
}

type TaggedMiddleware = MiddlewareHandler<AppEnv> & {
  [ROUTE_POLICY_SYMBOL]?: TaggedPolicyMeta;
};

export function tagPolicyMiddleware(
  policy: RoutePolicyName,
  middleware: MiddlewareHandler<AppEnv>,
): MiddlewareHandler<AppEnv> {
  Object.defineProperty(middleware, ROUTE_POLICY_SYMBOL, {
    value: { policy } satisfies TaggedPolicyMeta,
    enumerable: false,
    configurable: false,
  });
  return middleware;
}

export function getMiddlewarePolicy(handler: unknown): RoutePolicyName | null {
  if (typeof handler !== 'function') return null;
  const meta = (handler as TaggedMiddleware)[ROUTE_POLICY_SYMBOL];
  return meta ? meta.policy : null;
}

export function defineRoute<P extends string, R extends Omit<RouteConfig, 'path'> & { path: P }>(
  config: R & {
    policy: MiddlewareHandler<AppEnv>;
    module?: ModuleKey;
  },
) {
  const { policy, module: moduleKey, middleware, ...rest } = config;

  if (!getMiddlewarePolicy(policy)) {
    throw new Error(
      `defineRoute("${config.method.toUpperCase()} ${config.path}") requires a policy middleware created via tagPolicyMiddleware.`,
    );
  }

  const existing = Array.isArray(middleware) ? middleware : middleware ? [middleware] : [];
  const combined: MiddlewareHandler<AppEnv>[] = [
    policy,
    ...(moduleKey ? [requireModuleEnabled(moduleKey)] : []),
    ...(existing as MiddlewareHandler<AppEnv>[]),
  ];

  return createRoute({
    ...(rest as unknown as R),
    middleware: combined,
  });
}

export interface RoutePolicyInspection {
  totalRoutes: number;
  protectedRoutes: number;
  unprotectedRoutes: string[];
  policyByRoute: Map<string, RoutePolicyName>;
}

/**
 * Invariant #1 walker: inspects Hono's concrete route table and verifies
 * 100% of API and health routes carry an explicit ROUTE_POLICY_SYMBOL middleware.
 */
export function inspectAppRoutePolicies(app: Pick<Hono<AppEnv>, 'routes'>): RoutePolicyInspection {
  const grouped = new Map<string, { method: string; path: string; handlers: unknown[] }>();
  const allPathMiddlewares = new Map<string, unknown[]>();

  for (const route of app.routes) {
    const method = route.method.toUpperCase();
    const routePath = route.path;

    if (method === 'ALL') {
      const list = allPathMiddlewares.get(routePath) ?? [];
      list.push(route.handler);
      allPathMiddlewares.set(routePath, list);
      continue;
    }

    // Only inspect API and /health endpoints (ignore static SPA fallback outside /api and /health)
    if (routePath !== '/health' && !routePath.startsWith('/api/')) {
      continue;
    }

    const key = `${method} ${routePath}`;
    const entry = grouped.get(key) ?? { method, path: routePath, handlers: [] };
    entry.handlers.push(route.handler);
    grouped.set(key, entry);
  }

  const unprotectedRoutes: string[] = [];
  const policyByRoute = new Map<string, RoutePolicyName>();

  for (const [key, entry] of grouped.entries()) {
    const exactAll = allPathMiddlewares.get(entry.path) ?? [];
    const candidates = [...entry.handlers, ...exactAll];
    let matchedPolicy: RoutePolicyName | null = null;
    for (const fn of candidates) {
      const p = getMiddlewarePolicy(fn);
      if (p) {
        matchedPolicy = p;
        break;
      }
    }
    if (matchedPolicy) {
      policyByRoute.set(key, matchedPolicy);
    } else {
      unprotectedRoutes.push(key);
    }
  }

  return {
    totalRoutes: grouped.size,
    protectedRoutes: policyByRoute.size,
    unprotectedRoutes,
    policyByRoute,
  };
}
