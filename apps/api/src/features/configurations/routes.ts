import {
  AdminConfigurationSchema,
  ApiErrorSchema,
  EmailTemplatePreviewSchema,
  EmailTemplateSchema,
  EmailTemplatesListResponseSchema,
  PublicConfigurationSchema,
  TestEmailRequestSchema,
  TestEmailResponseSchema,
  UpdateConfigurationSchema,
  UpdateEmailTemplateSchema,
  UsersListResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { badRequest, unauthorized } from '../../core/errors.js';
import { errors, json } from '../../core/openapi.js';
import {
  defineRoute,
  publicRoute,
  requireAdmin,
  requirePermission,
} from '../../core/permissions/index.js';
import { PersonalDataKeeper } from '../../core/personal-data.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { ConfigurationsRepository } from './repository.js';
import { ConfigurationsService } from './service.js';

const TemplatePathParamsSchema = z.object({
  key: z.string().min(1),
  locale: z.string().regex(/^[a-z]{2}(-[a-z0-9]{2,4})?$/i, 'Invalid locale format'),
});

export function createConfigurationsRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new ConfigurationsService(
    new ConfigurationsRepository(deps.prisma),
    deps.env,
    deps.mail,
    deps.realtime,
  );

  const publicConfigRoute = defineRoute({
    method: 'get',
    path: '/public',
    tags: ['Configurations'],
    policy: publicRoute,
    responses: {
      200: {
        description:
          'Public branding, module toggles, and auth provider availability (no user/ban lists)',
        content: { 'application/json': { schema: PublicConfigurationSchema } },
      },
    },
  });

  router.openapi(publicConfigRoute, async (c) => {
    const config = await service.getPublicConfiguration();
    return c.json(config, 200);
  });

  const getAdminConfigRoute = defineRoute({
    method: 'get',
    path: '/',
    tags: ['Configurations'],
    policy: requireAdmin,
    responses: {
      200: {
        description: 'Full administrator application configuration',
        content: { 'application/json': { schema: AdminConfigurationSchema } },
      },
      401: {
        description: 'Unauthorized',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      403: {
        description: 'Forbidden',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(getAdminConfigRoute, async (c) => {
    const config = await service.getAdminConfiguration();
    return c.json(config, 200);
  });

  const updateAdminConfigRoute = defineRoute({
    method: 'patch',
    path: '/',
    tags: ['Configurations'],
    policy: requireAdmin,
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: UpdateConfigurationSchema } },
      },
    },
    responses: {
      200: {
        description: 'The configuration after changing only what was sent',
        content: { 'application/json': { schema: AdminConfigurationSchema } },
      },
      400: {
        description: 'Validation error',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(updateAdminConfigRoute, async (c) => {
    const payload = c.req.valid('json');
    const updated = await service.updateConfiguration(payload);
    return c.json(updated, 200);
  });

  router.openapi(
    defineRoute({
      method: 'post',
      path: '/postpone-deletion',
      tags: ['Configurations'],
      policy: requireAdmin,
      responses: {
        200: json('Old personal data stays three months longer', AdminConfigurationSchema),
        ...errors,
      },
    }),
    async (c) => {
      await new PersonalDataKeeper(deps).postpone();
      return c.json(await service.getAdminConfiguration(), 200);
    },
  );

  const listUsersRoute = defineRoute({
    method: 'get',
    path: '/users',
    tags: ['Configurations'],
    policy: requireAdmin,
    responses: {
      200: {
        description: 'Searchable list of users for administrator role and ban management',
        content: { 'application/json': { schema: UsersListResponseSchema } },
      },
    },
  });

  router.openapi(listUsersRoute, async (c) => {
    const query = c.req.query('q') ?? c.req.query('search') ?? '';
    const limitParam = Number(c.req.query('limit') ?? 50);
    const limit = Number.isFinite(limitParam) ? limitParam : 50;
    const users = await service.searchUsers(query, limit);
    return c.json({ users }, 200);
  });

  const listEmailTemplatesRoute = defineRoute({
    method: 'get',
    path: '/email-templates',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    responses: {
      200: {
        description: 'All email templates for a locale',
        content: { 'application/json': { schema: EmailTemplatesListResponseSchema } },
      },
    },
  });

  router.openapi(listEmailTemplatesRoute, async (c) => {
    const locale = c.req.query('locale');
    const templates = await service.listEmailTemplates(locale);
    return c.json({ templates }, 200);
  });

  const getEmailTemplateRoute = defineRoute({
    method: 'get',
    path: '/email-templates/{key}/{locale}',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    request: { params: TemplatePathParamsSchema },
    responses: {
      200: {
        description: 'Single email template',
        content: { 'application/json': { schema: EmailTemplateSchema } },
      },
    },
  });

  router.openapi(getEmailTemplateRoute, async (c) => {
    const { key, locale } = c.req.valid('param');
    const template = await service.getEmailTemplate(key, locale);
    return c.json(template, 200);
  });

  const updateEmailTemplateRoute = defineRoute({
    method: 'put',
    path: '/email-templates/{key}/{locale}',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    request: {
      params: TemplatePathParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: UpdateEmailTemplateSchema } },
      },
    },
    responses: {
      200: {
        description: 'Updated email template',
        content: { 'application/json': { schema: EmailTemplateSchema } },
      },
      400: {
        description: 'Invalid MJML or Handlebars syntax',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(updateEmailTemplateRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();
    const { key, locale } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await service.updateEmailTemplate(key, locale, body, user.id);
    return c.json(updated, 200);
  });

  const resetEmailTemplateRoute = defineRoute({
    method: 'post',
    path: '/email-templates/{key}/{locale}/reset',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    request: { params: TemplatePathParamsSchema },
    responses: {
      200: {
        description: 'Reset email template to built-in default',
        content: { 'application/json': { schema: EmailTemplateSchema } },
      },
    },
  });

  router.openapi(resetEmailTemplateRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();
    const { key, locale } = c.req.valid('param');
    const reset = await service.resetEmailTemplate(key, locale, user.id);
    return c.json(reset, 200);
  });

  const previewEmailTemplateRoute = defineRoute({
    method: 'get',
    path: '/email-templates/{key}/{locale}/preview',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    request: { params: TemplatePathParamsSchema },
    responses: {
      200: {
        description: 'Compiled HTML preview of email template',
        content: {
          'application/json': { schema: EmailTemplatePreviewSchema },
          'text/html': { schema: z.string() },
        },
      },
    },
  });

  router.openapi(previewEmailTemplateRoute, async (c) => {
    const { key, locale } = c.req.valid('param');
    const normalizedKey = service.parseTemplateKey(key);
    const normalizedLocale = service.parseLocale(locale);
    const preview = await service.previewEmailTemplate(
      normalizedKey,
      normalizedLocale,
      c.get('user'),
    );
    if (c.req.query('download') === 'true') {
      c.header(
        'Content-Disposition',
        `attachment; filename="${normalizedKey}-${normalizedLocale}.html"`,
      );
      c.header('X-Content-Type-Options', 'nosniff');
      return c.html(preview.html, 200);
    }
    return c.json(preview, 200);
  });

  const testEmailTemplateRoute = defineRoute({
    method: 'post',
    path: '/email-templates/{key}/{locale}/test',
    tags: ['Email Templates'],
    policy: requirePermission('emails.manage'),
    request: { params: TemplatePathParamsSchema },
    responses: {
      200: {
        description: 'Test email sent',
        content: { 'application/json': { schema: TestEmailResponseSchema } },
      },
      400: {
        description: 'Missing email address',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      502: {
        description: 'SMTP failure',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(testEmailTemplateRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();
    const { key, locale } = c.req.valid('param');
    let recipientOverride: string | undefined;
    const rawText = (await c.req.text()).trim();
    if (rawText.length > 0) {
      let rawBody: unknown;
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        throw badRequest('VALIDATION_ERROR', 'Invalid JSON body for test email request');
      }
      const parsed = TestEmailRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        throw badRequest(
          'VALIDATION_ERROR',
          'Invalid test email recipient',
          z.flattenError(parsed.error),
        );
      }
      if (parsed.data?.recipientEmail) {
        recipientOverride = parsed.data.recipientEmail;
      }
    }
    const result = await service.sendTestEmail(key, locale, user, recipientOverride);
    return c.json(result, 200);
  });

  return router;
}
