/**
 * Resumable chunked CSV upload for campaigns. The backend appends chunks idempotently per byte offset, so a failed
 * chunk is simply retried from the offset the server last acknowledged; nothing is ever sent twice into the list.
 */

export const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_CHUNK_RETRIES = 3;

export interface UploadProgress {
  sent: number;
  total: number;
}

export interface ChunkAck {
  offset: number;
}

export interface UploadTransport<TDone> {
  start: () => Promise<{ upload_id: string; offset: number }>;
  putChunk: (uploadId: string, offset: number, bytes: Blob) => Promise<ChunkAck>;
  complete: (uploadId: string) => Promise<TDone>;
}

export interface UploadOptions {
  chunkBytes?: number;
  retries?: number;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}

export async function uploadCsvInChunks<TDone>(
  file: Blob,
  transport: UploadTransport<TDone>,
  { chunkBytes = DEFAULT_CHUNK_BYTES, retries = MAX_CHUNK_RETRIES, onProgress, signal }: UploadOptions = {}
): Promise<TDone> {
  if (file.size === 0) throw new Error("The file is empty.");
  if (chunkBytes < 1) throw new Error("chunkBytes must be positive.");
  const session = await transport.start();
  let offset = session.offset;
  onProgress?.({ sent: offset, total: file.size });
  while (offset < file.size) {
    if (signal?.aborted) throw new Error("Upload cancelled.");
    const part = file.slice(offset, Math.min(offset + chunkBytes, file.size));
    let ack: ChunkAck | null = null;
    for (let attempt = 0; attempt <= retries && ack === null; attempt += 1) {
      try {
        ack = await transport.putChunk(session.upload_id, offset, part);
      } catch (error) {
        if (attempt === retries) throw error;
      }
    }
    // Trust the server's offset: it is what makes a retry after a lost response safe.
    offset = ack !== null && ack.offset > offset ? ack.offset : offset + part.size;
    onProgress?.({ sent: Math.min(offset, file.size), total: file.size });
  }
  return transport.complete(session.upload_id);
}
