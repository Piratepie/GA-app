import type { MediaFileDto } from '@ga-app/shared';
import { apiFetch } from './http';

export function apiUploadFile<T>(
  path: string,
  file: File,
  fields: Record<string, string> = {},
): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return apiFetch<T>(path, { method: 'POST', body: form });
}

export const apiUploadImage = (file: File) => apiUploadFile<MediaFileDto>('/media/images', file);

export const apiUploadAttachment = (file: File, kind: 'PUBLIC_ATTACHMENT' | 'PRIVATE_ATTACHMENT') =>
  apiUploadFile<MediaFileDto>('/media/attachments', file, { kind });
