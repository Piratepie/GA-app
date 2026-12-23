/** 128-bit random id. Unlike crypto.randomUUID() this also works on a plain http:// LAN address. */
export function createRandomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
