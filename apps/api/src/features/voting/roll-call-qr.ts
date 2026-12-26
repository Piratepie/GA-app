import crypto from 'node:crypto';
import { ROLL_CALL_NUMBER_LENGTH, ROLL_CALL_QR_WINDOW_SECONDS } from '@ga-app/shared';

const WINDOW_MS = ROLL_CALL_QR_WINDOW_SECONDS * 1000;
/** How long a number still works after it left the screen, for somebody who was just typing it. */
const NUMBER_GRACE_MS = 5_000;
/**
 * Time to open the page and wait for the next number. Longer helps people outside the room more than
 * a very slow phone, which can scan again and then opens the page faster.
 */
const MAX_WINDOWS_SINCE_SCAN = 2;

function hmac(secret: string, text: string): Buffer {
  return crypto.createHmac('sha256', secret).update(text).digest();
}

function sign(secret: string, sessionId: string, window: number): string {
  return hmac(secret, `${sessionId}:${window}`).toString('base64url');
}

function numberOf(secret: string, sessionId: string, window: number): string {
  const random = hmac(secret, `${sessionId}:${window}:number`).readUInt32BE(0);
  return String(random % 10 ** ROLL_CALL_NUMBER_LENGTH).padStart(ROLL_CALL_NUMBER_LENGTH, '0');
}

function windowAt(time: number): number {
  return Math.floor(time / WINDOW_MS);
}

export function createQrSecret(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** What the screen in the room shows now: the token inside the QR code, and the number next to it. */
export function issueQrCode(
  secret: string,
  sessionId: string,
  now: Date,
): { token: string; number: string; expiresAt: Date } {
  const window = windowAt(now.getTime());
  return {
    token: `${window}.${sign(secret, sessionId, window)}`,
    number: numberOf(secret, sessionId, window),
    expiresAt: new Date((window + 1) * WINDOW_MS),
  };
}

/** The moment that the QR code was on the screen, or null if we did not make it. */
function scannedWindow(secret: string, sessionId: string, token: string): number | null {
  const match = /^(\d{1,12})\.([\w-]{43})$/.exec(token);
  if (!match?.[1] || !match[2]) return null;
  const window = Number(match[1]);
  const expected = sign(secret, sessionId, window);
  return crypto.timingSafeEqual(Buffer.from(match[2]), Buffer.from(expected)) ? window : null;
}

/**
 * The number has to come after the scanned QR code. A picture shows both of the same moment, so
 * whoever gets it from somebody in the room cannot check in with it, however fast it is sent.
 */
export function verifyCheckIn(
  secret: string,
  sessionId: string,
  { token, number }: { token: string; number: string },
  now: Date,
): 'OK' | 'INVALID_QR_TOKEN' | 'CHECK_IN_NUMBER_TOO_EARLY' | 'WRONG_CHECK_IN_NUMBER' {
  const scanned = scannedWindow(secret, sessionId, token);
  const current = windowAt(now.getTime());
  if (scanned === null || scanned > current || current - scanned > MAX_WINDOWS_SINCE_SCAN) {
    return 'INVALID_QR_TOKEN';
  }
  const accepted = [current, windowAt(now.getTime() - NUMBER_GRACE_MS)];
  if (accepted.some((w) => w > scanned && numberOf(secret, sessionId, w) === number)) return 'OK';
  return numberOf(secret, sessionId, scanned) === number
    ? 'CHECK_IN_NUMBER_TOO_EARLY'
    : 'WRONG_CHECK_IN_NUMBER';
}
