import type { IDiagnosticEvent } from "@sps/shared-utils";
import { readDiagnostic } from "../../../libs/shared/backend/utils/src/lib/logger/error-record/projection";

export const batchSize = 100;
export const maximumLineBytes = 64 * 1024;
export const retentionMs = 14 * 24 * 60 * 60 * 1000;

export interface IBatch {
  cursor: string;
  records: IDiagnosticEvent[];
  coverageGap?: boolean;
  more?: boolean;
}

export interface IReader {
  stream: string;
  read(cursor?: string): Promise<IBatch>;
}

export interface ICheckpointStore {
  checkpoint(stream: string): Promise<string | undefined>;
  deliver(input: {
    stream: string;
    previousCursor?: string;
    cursor: string;
    records: IDiagnosticEvent[];
    coverageGap?: boolean;
  }): Promise<{ applied: boolean; cursor?: string; inserted: number }>;
}

export async function collectBatch(reader: IReader, store: ICheckpointStore) {
  const previousCursor = await store.checkpoint(reader.stream);
  const batch = await reader.read(previousCursor);
  const delivery = await store.deliver({
    stream: reader.stream,
    previousCursor,
    cursor: batch.cursor,
    records: batch.records,
    coverageGap: batch.coverageGap,
  });
  return {
    ...delivery,
    more: !delivery.applied || batch.more,
    coverageGap: delivery.applied && batch.coverageGap,
  };
}

export function parseJson(line: string, maxBytes = maximumLineBytes): unknown {
  if (Buffer.byteLength(line) > maxBytes) {
    return undefined;
  }
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export function parseDiagnostic(line: string, source: string) {
  return readDiagnostic(parseJson(line), source);
}

/** Keep an untrusted overlong input out of memory while consuming its newline. */
export async function* boundedLines(
  chunks: AsyncIterable<Buffer | string>,
  maxBytes = maximumLineBytes,
) {
  let buffers: Buffer[] = [];
  let size = 0;
  let oversized = false;
  for await (const chunk of chunks) {
    const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    let start = 0;
    while (start < bytes.length) {
      const newline = bytes.indexOf(10, start);
      const end = newline === -1 ? bytes.length : newline;
      const count = end - start;
      if (!oversized && size + count <= maxBytes) {
        buffers.push(bytes.subarray(start, end));
        size += count;
      } else {
        buffers = [];
        oversized = true;
      }
      if (newline !== -1) {
        yield oversized
          ? undefined
          : Buffer.concat(buffers, size).toString("utf8");
        buffers = [];
        size = 0;
        oversized = false;
      }
      start = end + 1;
    }
  }
  if (size || oversized) {
    yield oversized ? undefined : Buffer.concat(buffers, size).toString("utf8");
  }
}
