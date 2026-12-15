import type { Readable } from 'node:stream';

export interface StoragePutMeta {
  contentType?: string;
}

export interface StorageAdapter {
  put(key: string, data: Buffer | Readable, meta?: StoragePutMeta): Promise<void>;
  getStream(key: string): Promise<Readable>;
  getBuffer(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}
