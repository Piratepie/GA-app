import { Prisma } from '../../generated/prisma/client.js';

/** P2002: must be unique. P2003: something still refers to it. P2025: it does not exist. */
export function isErrorCode(err: unknown, code: 'P2002' | 'P2003' | 'P2025'): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}
