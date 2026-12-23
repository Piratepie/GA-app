import { ApiErrorSchema } from '@ga-app/shared';
import type { z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AppEnv } from '../types.js';
import { unauthorized } from './errors.js';
import type { CurrentUser } from './permissions/effective.js';

/** Small helpers that keep route definitions down to what is specific to the route. */

export const json = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { 'application/json': { schema } },
});

export const body = <T extends z.ZodType>(schema: T) => ({
  required: true,
  content: { 'application/json': { schema } },
});

export const errors = {
  400: json('Invalid request', ApiErrorSchema),
  403: json('Not allowed', ApiErrorSchema),
  404: json('Not found', ApiErrorSchema),
  409: json('Not possible in the current state', ApiErrorSchema),
};

export const xlsx = { 200: { description: 'Excel workbook (.xlsx)' }, ...errors };

export const docx = { 200: { description: 'Word document (.docx)' }, ...errors };

/** The signed-in user. Every policy except `publicRoute` and `requireGuestCode` guarantees one. */
export function currentUser(c: Context<AppEnv>): CurrentUser {
  const user = c.get('user');
  if (!user) throw unauthorized();
  return user;
}
