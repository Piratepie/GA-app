import {
  BadgeProgressResponseSchema,
  BadgeRuleSchema,
  BadgeSchema,
  BadgesListResponseSchema,
  SaveBadgeSchema,
  UserBadgeSchema,
  UserBadgesResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth, requirePermission } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { BadgesRepository } from './repository.js';
import { BadgesService } from './service.js';

const tags = ['Badges'];
const module = 'badges';
const params = z.object({ id: z.string().min(1) });
const OwnParams = z.object({ badgeId: z.string().min(1) });
const UserBadgeParams = params.extend({ badgeId: z.string().min(1) });
const noContent = { 204: { description: 'Done' }, ...errors };

export function createBadgesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new BadgesService(new BadgesRepository(deps.prisma));

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('All badges', BadgesListResponseSchema), ...errors },
    }),
    async (c) => c.json({ badges: await service.list() }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { body: body(SaveBadgeSchema) },
      responses: { 201: json('Created', BadgeSchema), ...errors },
    }),
    async (c) => c.json(await service.create(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params, body: body(SaveBadgeSchema) },
      responses: { 200: json('Updated', BadgeSchema), ...errors },
    }),
    async (c) => c.json(await service.update(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}/rule',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params, body: body(BadgeRuleSchema) },
      responses: { 200: json('When the app gives this badge', BadgeSchema), ...errors },
    }),
    async (c) => c.json(await service.setRule(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params },
      responses: noContent,
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}

/** Mounted under `/users`. The routes for `me` come first, because `{id}` matches them too. */
export function createUserBadgesRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new BadgesService(new BadgesRepository(deps.prisma));

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/me/badges',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('Your badges', UserBadgesResponseSchema), ...errors },
    }),
    async (c) => c.json({ badges: await service.listEarned(currentUser(c).id) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/me/badge-progress',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('How far you are', BadgeProgressResponseSchema), ...errors },
    }),
    async (c) => c.json(await service.progress(currentUser(c).id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/me/badges/{badgeId}',
      tags,
      policy: requireAuth,
      module,
      request: { params: OwnParams },
      responses: { 200: json('Your badge, now marked as seen', UserBadgeSchema), ...errors },
    }),
    async (c) =>
      c.json(await service.viewOwn(currentUser(c).id, c.req.valid('param').badgeId), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/badges',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params },
      responses: { 200: json('Badges of a user', UserBadgesResponseSchema), ...errors },
    }),
    async (c) => c.json({ badges: await service.listEarned(c.req.valid('param').id) }, 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}/badges/{badgeId}',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params: UserBadgeParams },
      responses: { 200: json('Badge of a user, left unseen', UserBadgeSchema), ...errors },
    }),
    async (c) => {
      const { id, badgeId } = c.req.valid('param');
      return c.json(await service.viewEarned(id, badgeId), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/{id}/badges/{badgeId}',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params: UserBadgeParams },
      responses: { 201: json('Awarded', UserBadgeSchema), ...errors },
    }),
    async (c) => {
      const { id, badgeId } = c.req.valid('param');
      return c.json(await service.award(id, badgeId), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}/badges/{badgeId}',
      tags,
      policy: requirePermission('badges.manage'),
      module,
      request: { params: UserBadgeParams },
      responses: noContent,
    }),
    async (c) => {
      const { id, badgeId } = c.req.valid('param');
      await service.revoke(id, badgeId);
      return c.body(null, 204);
    },
  );

  return router;
}
