import {
  CalendarEntrySchema,
  CalendarItemsResponseSchema,
  CalendarQuerySchema,
  CalendarSubscriptionSchema,
  GoogleCalendarSchema,
  GoogleCalendarsResponseSchema,
  LabelGoogleCalendarSchema,
  LinkedCalendarQuerySchema,
  LinkGoogleCalendarSchema,
  SaveCalendarEntrySchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { body, currentUser, errors, json } from '../../core/openapi.js';
import {
  defineRoute,
  publicRoute,
  requireAuth,
  requirePermission,
} from '../../core/permissions/index.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { GoogleCalendars } from './google-calendars.js';
import { CalendarRepository } from './repository.js';
import { CalendarService } from './service.js';
import { CalendarSubscriptions } from './subscriptions.js';

const tags = ['Calendar'];
const module = 'dashboard';
const manager = requirePermission('calendar.manage');

const params = z.object({ id: z.string().min(1) });

export function createCalendarRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new CalendarService(new CalendarRepository(deps.prisma), deps);
  const google = new GoogleCalendars(deps);
  const subscriptions = new CalendarSubscriptions(service, deps);

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/',
      tags,
      policy: requireAuth,
      module,
      request: { query: CalendarQuerySchema },
      responses: {
        200: json('Everything in a period, in order of date', CalendarItemsResponseSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await service.list(c.req.valid('query'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/linked',
      tags,
      policy: requireAuth,
      module,
      request: { query: LinkedCalendarQuerySchema },
      responses: {
        200: json('Entries about one topic, opportunity, and so on', CalendarItemsResponseSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await service.listLinkedTo(c.req.valid('query'), currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/',
      tags,
      policy: manager,
      module,
      request: { body: body(SaveCalendarEntrySchema) },
      responses: { 201: json('Created', CalendarEntrySchema), ...errors },
    }),
    async (c) => c.json(await service.create(c.req.valid('json'), currentUser(c)), 201),
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/google',
      tags,
      policy: manager,
      module,
      responses: {
        200: json('Linked Google Calendars, without address', GoogleCalendarsResponseSchema),
        ...errors,
      },
    }),
    async (c) => c.json(await google.list(), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/google',
      tags,
      policy: manager,
      module,
      request: { body: body(LinkGoogleCalendarSchema) },
      responses: { 201: json('Linked', GoogleCalendarSchema), ...errors },
    }),
    async (c) => c.json(await google.link(c.req.valid('json')), 201),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/google/{id}/refresh',
      tags,
      policy: manager,
      module,
      request: { params },
      responses: { 200: json('What Google has now', GoogleCalendarSchema), ...errors },
    }),
    async (c) => c.json(await google.refresh(c.req.valid('param').id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/google/{id}',
      tags,
      policy: manager,
      module,
      request: { params, body: body(LabelGoogleCalendarSchema) },
      responses: { 200: json('With its new label', GoogleCalendarSchema), ...errors },
    }),
    async (c) => c.json(await google.label(c.req.valid('param').id, c.req.valid('json')), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/google/{id}',
      tags,
      policy: manager,
      module,
      request: { params },
      responses: { 204: { description: 'Not linked any more' }, ...errors },
    }),
    async (c) => {
      await google.unlink(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/subscription',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('Your own address', CalendarSubscriptionSchema), ...errors },
    }),
    async (c) => c.json(await subscriptions.find(currentUser(c).id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/subscription',
      tags,
      policy: requireAuth,
      module,
      responses: { 200: json('Your own address', CalendarSubscriptionSchema), ...errors },
    }),
    async (c) => c.json(await subscriptions.start(currentUser(c).id), 200),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/subscription',
      tags,
      policy: requireAuth,
      module,
      responses: { 204: { description: 'The address does not work any more' }, ...errors },
    }),
    async (c) => {
      await subscriptions.stop(currentUser(c).id);
      return c.body(null, 204);
    },
  );

  // Public, because Google and Apple cannot sign in. The address is the key.
  router.openapi(
    defineRoute({
      method: 'get',
      path: '/subscription/{file}',
      tags,
      policy: publicRoute,
      module,
      request: { params: z.object({ file: z.string().endsWith('.ics').max(100) }) },
      responses: {
        200: {
          description: 'The calendar as an iCal file',
          content: { 'text/calendar': { schema: z.string() } },
        },
        ...errors,
      },
    }),
    async (c) => {
      const file = await subscriptions.read(c.req.valid('param').file.slice(0, -'.ics'.length));
      return c.body(file, 200, {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex',
      });
    },
  );

  router.openapi(
    defineRoute({
      method: 'get',
      path: '/{id}',
      tags,
      policy: requireAuth,
      module,
      request: { params },
      responses: { 200: json('Calendar entry', CalendarEntrySchema), ...errors },
    }),
    async (c) => c.json(await service.view(c.req.valid('param').id, currentUser(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: 'put',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params, body: body(SaveCalendarEntrySchema) },
      responses: { 200: json('Updated', CalendarEntrySchema), ...errors },
    }),
    async (c) =>
      c.json(
        await service.update(c.req.valid('param').id, c.req.valid('json'), currentUser(c)),
        200,
      ),
  );

  router.openapi(
    defineRoute({
      method: 'delete',
      path: '/{id}',
      tags,
      policy: manager,
      module,
      request: { params },
      responses: { 204: { description: 'Deleted' }, ...errors },
    }),
    async (c) => {
      await service.delete(c.req.valid('param').id);
      return c.body(null, 204);
    },
  );

  return router;
}
