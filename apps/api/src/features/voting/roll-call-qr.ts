import crypto from 'node:crypto';
import { ROLL_CALL_QR_WINDOW_SECONDS } from '@ga-app/shared';

const WINDOW_MS = ROLL_CALL_QR_WINDOW_SECONDS * 1000;

function sign(secret: string, sessionId: string, window: number): string {
  return crypto.createHmac('sha256', secret).update(`${sessionId}:${window}`).digest('base64url');
}

export function createQrSecret(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function issueQrToken(
  secret: string,
  sessionId: string,
  now: Date,
): { token: string; expiresAt: Date } {
  const window = Math.floor(now.getTime() / WINDOW_MS);
  return {
    token: `${window}.${sign(secret, sessionId, window)}`,
    expiresAt: new Date((window + 1) * WINDOW_MS),
  };
}

/** Accepts the current window and one on either side, for slow scans and small clock differences. */
export function verifyQrToken(
  secret: string,
  sessionId: string,
  token: string,
  now: Date,
): boolean {
  const match = /^(\d{1,12})\.([\w-]{43})$/.exec(token);
  if (!match?.[1] || !match[2]) return false;
  const window = Number(match[1]);
  const current = Math.floor(now.getTime() / WINDOW_MS);
  if (Math.abs(window - current) > 1) return false;
  return crypto.timingSafeEqual(
    Buffer.from(match[2]),
    Buffer.from(sign(secret, sessionId, window)),
  );
}
