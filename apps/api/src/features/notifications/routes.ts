import {
  AddPushDeviceSchema,
  FollowSchema,
  FollowTargetTypeSchema,
  NotificationListSchema,
  NotificationSettingsSchema,
  PushEndpointSchema,
  PushKeySchema,
  PushStatusSchema,
  ReadNotificationsSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import { defineRoute, requireAuth } from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { NotificationsRepository } from './repository.js';
import { NotificationsService } from './service.js';

const tags = ['Notifications'];
const params = z.object({ type: FollowTargetTypeSchema, id: z.string().min(1) });
const listResponses = {
  200: json('Your newest notifications', NotificationListSchema),
  ...errors,
};
const settingsResponses = {
  200: json('Which groups you switched off', NotificationSettingsSchema),
  ...errors,
};
const pushResponses = {
  200: json('Whether this device gets your notifications', PushStatusSchema),
  ...errors,
};
const followResponses = { 200: json('Whether you follow it', FollowSchema), ...errors };

/** Everything here is about the signed-in user only. */
export function createNotificationsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new NotificationsService(new NotificationsRepository(deps.prisma), deps);

  router.openapi(
    defineRoute({ method: 'get', path: '/', tags, policy: requireAuth, responses: listResponses }),
    async (c) => c.json(await service.list(currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/read',
      tags,
      policy: requireAuth,
      request: { body: body(ReadNotificationsSchema) },
      responses: listResponses,
    }),
    async (c) => c.json(await service.markRead(c.req.valid('json'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/settings',
      tags,
      policy: requireAuth,
      responses: settingsResponses,
    }),
    (c) => c.json(service.settings(currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/settings',
      tags,
      policy: requireAuth,
      request: { body: body(NotificationSettingsSchema) },
      responses: settingsResponses,
    }),
    async (c) => c.json(await service.saveSettings(c.req.valid('json'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/follows/{type}/{id}',
      tags,
      policy: requireAuth,
      request: { params },
      responses: followResponses,
    }),
    async (c) => {
      const { type, id } = c.req.valid('param');
      return c.json(await service.isFollowing(type, id, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/follows/{type}/{id}',
      tags,
      policy: requireAuth,
      request: { params },
      responses: followResponses,
    }),
    async (c) => {
      const { type, id } = c.req.valid('param');
      return c.json(await service.follow(type, id, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/follows/{type}/{id}',
      tags,
      policy: requireAuth,
      request: { params },
      responses: followResponses,
    }),
    async (c) => {
      const { type, id } = c.req.valid('param');
      return c.json(await service.unfollow(type, id, currentUser(c)), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/push',
      tags,
      policy: requireAuth,
      responses: { 200: json('The key that browsers ask for', PushKeySchema), ...errors },
    }),
    async (c) => c.json(await service.pushKey(), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/push',
      tags,
      policy: requireAuth,
      request: { body: body(AddPushDeviceSchema) },
      responses: pushResponses,
    }),
    async (c) => c.json(await service.addDevice(c.req.valid('json'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/push/check',
      tags,
      policy: requireAuth,
      request: { body: body(PushEndpointSchema) },
      responses: pushResponses,
    }),
    async (c) =>
      c.json(await service.checkDevice(c.req.valid('json').endpoint, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/push/remove',
      tags,
      policy: requireAuth,
      request: { body: body(PushEndpointSchema) },
      responses: pushResponses,
    }),
    async (c) =>
      c.json(await service.removeDevice(c.req.valid('json').endpoint, currentUser(c)), 200),
  );

  return router;
}
