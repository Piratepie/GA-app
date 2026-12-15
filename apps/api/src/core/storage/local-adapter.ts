import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { badRequest, notFound } from '../errors.js';
import type { StorageAdapter, StoragePutMeta } from './adapter.js';

export class LocalStorageAdapter implements StorageAdapter {
  readonly rootDir: string;

  constructor(storageLocalDir: string) {
    this.rootDir = path.resolve(storageLocalDir);
  }

  resolveSafePath(key: string): string {
    if (
      !key ||
      key.includes('\0') ||
      key.includes('\\') ||
      key.startsWith('/') ||
      key.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
    ) {
      throw badRequest('INVALID_STORAGE_KEY', 'Invalid storage key');
    }

    const resolved = path.resolve(this.rootDir, key);
    const expectedPrefix = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!resolved.startsWith(expectedPrefix)) {
      throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
    }

    return resolved;
  }

  private isInsideCanonicalRoot(canonicalRoot: string, candidatePath: string): boolean {
    const expectedPrefix = canonicalRoot.endsWith(path.sep)
      ? canonicalRoot
      : `${canonicalRoot}${path.sep}`;
    return candidatePath.startsWith(expectedPrefix);
  }

  private async ensureCanonicalRoot(): Promise<string> {
    await fsp.mkdir(this.rootDir, { recursive: true });
    return fsp.realpath(this.rootDir);
  }

  private async tryGetCanonicalRoot(): Promise<string | null> {
    try {
      return await fsp.realpath(this.rootDir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  private async assertNoSymlinkEscape(canonicalRoot: string, key: string): Promise<string> {
    const segments = key.split('/');
    let current = canonicalRoot;

    for (const seg of segments) {
      current = path.join(current, seg);
      let stat: fs.Stats;
      try {
        stat = await fsp.lstat(current);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          break;
        }
        throw err;
      }

      if (stat.isSymbolicLink()) {
        throw badRequest('INVALID_STORAGE_KEY', 'Symbolic links are not permitted in storage');
      }

      const realCurrent = await fsp.realpath(current);
      if (!this.isInsideCanonicalRoot(canonicalRoot, realCurrent)) {
        throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
      }
    }

    return path.resolve(canonicalRoot, key);
  }

  async put(key: string, data: Buffer | Readable, _meta?: StoragePutMeta): Promise<void> {
    this.resolveSafePath(key);
    const canonicalRoot = await this.ensureCanonicalRoot();
    const targetPath = await this.assertNoSymlinkEscape(canonicalRoot, key);
    const parentDir = path.dirname(targetPath);

    await fsp.mkdir(parentDir, { recursive: true });
    const realParent = await fsp.realpath(parentDir);
    if (realParent !== canonicalRoot && !this.isInsideCanonicalRoot(canonicalRoot, realParent)) {
      throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
    }

    const safeTarget = path.join(realParent, path.basename(targetPath));
    const tmpPath = `${safeTarget}.${crypto.randomUUID()}.tmp`;

    try {
      if (Buffer.isBuffer(data)) {
        await fsp.writeFile(tmpPath, data);
      } else {
        await pipeline(data, fs.createWriteStream(tmpPath));
      }
      await fsp.rename(tmpPath, safeTarget);
    } catch (err) {
      await fsp.rm(tmpPath, { force: true }).catch(() => undefined);
      throw err;
    }
  }

  async getStream(key: string): Promise<Readable> {
    this.resolveSafePath(key);
    const canonicalRoot = await this.tryGetCanonicalRoot();
    if (!canonicalRoot) {
      throw notFound('FILE_NOT_FOUND', 'Stored file not found');
    }
    const targetPath = await this.assertNoSymlinkEscape(canonicalRoot, key);

    let realTarget: string;
    try {
      realTarget = await fsp.realpath(targetPath);
      await fsp.access(realTarget, fs.constants.R_OK);
    } catch {
      throw notFound('FILE_NOT_FOUND', 'Stored file not found');
    }

    if (!this.isInsideCanonicalRoot(canonicalRoot, realTarget)) {
      throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
    }

    return fs.createReadStream(realTarget);
  }

  async getBuffer(key: string): Promise<Buffer> {
    this.resolveSafePath(key);
    const canonicalRoot = await this.tryGetCanonicalRoot();
    if (!canonicalRoot) {
      throw notFound('FILE_NOT_FOUND', 'Stored file not found');
    }
    const targetPath = await this.assertNoSymlinkEscape(canonicalRoot, key);

    let realTarget: string;
    try {
      realTarget = await fsp.realpath(targetPath);
    } catch {
      throw notFound('FILE_NOT_FOUND', 'Stored file not found');
    }

    if (!this.isInsideCanonicalRoot(canonicalRoot, realTarget)) {
      throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
    }

    try {
      return await fsp.readFile(realTarget);
    } catch {
      throw notFound('FILE_NOT_FOUND', 'Stored file not found');
    }
  }

  async exists(key: string): Promise<boolean> {
    this.resolveSafePath(key);
    const canonicalRoot = await this.tryGetCanonicalRoot();
    if (!canonicalRoot) {
      return false;
    }
    const targetPath = await this.assertNoSymlinkEscape(canonicalRoot, key);

    try {
      const realTarget = await fsp.realpath(targetPath);
      if (!this.isInsideCanonicalRoot(canonicalRoot, realTarget)) {
        throw badRequest('INVALID_STORAGE_KEY', 'Storage key escapes root directory');
      }
      await fsp.access(realTarget, fs.constants.F_OK);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return false;
      }
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    this.resolveSafePath(key);
    const canonicalRoot = await this.tryGetCanonicalRoot();
    if (!canonicalRoot) {
      return;
    }
    const targetPath = await this.assertNoSymlinkEscape(canonicalRoot, key);
    await fsp.rm(targetPath, { force: true });
  }
}
