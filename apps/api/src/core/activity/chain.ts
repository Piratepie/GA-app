import crypto from 'node:crypto';
import type { ActivityLogEntry } from '../../generated/prisma/client.js';

const sha256 = (parts: ReadonlyArray<string | number | null>): string =>
  crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');

/** What the first entry has instead of the hash of the one before it. */
export const CHAIN_START = '0'.repeat(64);

export const newSalt = (): string => crypto.randomBytes(16).toString('hex');

/**
 * Stands for a piece of personal data. The salt is deleted together with the data, so that
 * afterwards nobody can find out what it was by trying names.
 */
export const hashOfPersonalPart = (salt: string, value: string | null): string =>
  sha256([salt, value]);

type Sealed = Omit<ActivityLogEntry, 'hash' | 'actorId' | 'actorSalt' | 'details' | 'detailsSalt'>;

export const hashOfEntry = (entry: Sealed): string =>
  sha256([
    entry.previousHash,
    entry.seq,
    entry.at.toISOString(),
    entry.action,
    entry.actorKind,
    entry.actorHash,
    entry.targetId,
    entry.detailsHash,
  ]);

/** Whether this entry is unchanged and comes right after the previous one. */
export function fitsAfter(
  previous: Pick<ActivityLogEntry, 'seq' | 'hash'> | null,
  entry: ActivityLogEntry,
): boolean {
  return (
    entry.seq === (previous?.seq ?? 0) + 1 &&
    entry.previousHash === (previous?.hash ?? CHAIN_START) &&
    entry.hash === hashOfEntry(entry) &&
    isSameOrRemoved(entry.actorId, entry.actorSalt, entry.actorHash) &&
    isSameOrRemoved(entry.details, entry.detailsSalt, entry.detailsHash)
  );
}

function isSameOrRemoved(value: string | null, salt: string | null, hash: string): boolean {
  return salt === null ? value === null : hashOfPersonalPart(salt, value) === hash;
}
