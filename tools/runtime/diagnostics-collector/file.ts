import { open, rename, stat, appendFile } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import type { IDiagnosticEvent } from "@sps/shared-utils";
import { diagnosticsVersion } from "../../../libs/shared/backend/utils/src/lib/logger/error-record/projection";
import {
  batchSize,
  boundedLines,
  maximumLineBytes,
  parseDiagnostic,
  type IBatch,
  type IReader,
} from "./reader";

const initial = "file:start";
const rotationBytes = 16 * 1024 * 1024;

interface IFile {
  handle: FileHandle;
  identity: string;
  size: number;
}

async function candidate(path: string): Promise<IFile | undefined> {
  const handle = await open(path, "r").catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") {
      throw error;
    }
    return undefined;
  });
  if (!handle) {
    return undefined;
  }
  const info = await handle.stat();
  if (!info.isFile()) {
    await handle.close();
    throw new Error("Diagnostic input must be a regular file");
  }
  return {
    handle,
    identity: "file:" + info.dev + ":" + info.ino,
    size: info.size,
  };
}

export class FileReader implements IReader {
  readonly stream: string;

  constructor(
    private path: string,
    private source: string,
    localStream: string,
  ) {
    this.stream = "local:" + localStream;
  }

  async read(cursor = initial): Promise<IBatch> {
    const files: IFile[] = [];
    try {
      // Open the newest pathname first: during rename, either it or .1 keeps the old inode.
      const current = await candidate(this.path);
      if (current) {
        files.unshift(current);
      }
      const previous = await candidate(this.path + ".1");
      if (previous && previous.identity !== current?.identity) {
        files.unshift(previous);
      } else {
        await previous?.handle.close();
      }
      if (!files.length) {
        return { cursor, records: [] };
      }
      const separator = cursor.lastIndexOf(":");
      const identity = cursor.slice(0, separator);
      const offset = Number(cursor.slice(separator + 1));
      let index = files.findIndex((file) => file.identity === identity);
      let gap = false;
      let position = offset;
      if (
        index < 0 ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset > files[index].size
      ) {
        gap = cursor !== initial;
        index = 0;
        position = 0;
      }
      const records: IDiagnosticEvent[] = [];
      let count = 0;
      let more = false;
      let last = cursor;
      for (; index < files.length; index += 1, position = 0) {
        const file = files[index];
        // At most a fixed number of bytes and lines are read on each poll.
        const limit = Math.min(file.size - position, maximumLineBytes * 2);
        const buffer = Buffer.alloc(limit);
        const { bytesRead } = await file.handle.read(
          buffer,
          0,
          limit,
          position,
        );
        let start = 0;
        while (start < bytesRead && count < batchSize) {
          const newline = buffer.indexOf(10, start);
          if (newline < 0 || newline >= bytesRead) {
            break;
          }
          if (newline - start <= maximumLineBytes) {
            const record = parseDiagnostic(
              buffer.subarray(start, newline).toString("utf8"),
              this.source,
            );
            if (record) {
              records.push(record);
            }
          }
          count += 1;
          start = newline + 1;
        }
        if (start === 0 && bytesRead > maximumLineBytes) {
          // Capture only writes complete bounded lines. An externally supplied overlong
          // fragment is a damaged input; advance through it and advertise a gap.
          start = bytesRead;
          gap = true;
        }
        position += start;
        last = file.identity + ":" + position;
        more = count >= batchSize || position < file.size - (bytesRead - start);
        if (more || (position < file.size && index === files.length - 1)) {
          break;
        }
        if (position < file.size) {
          gap = true;
        }
      }
      return { cursor: last, records, coverageGap: gap, more };
    } finally {
      await Promise.all(files.map((file) => file.handle.close()));
    }
  }
}

/** Local-only safe input. Rotate between complete lines, keeping at most two files. */
export async function captureFile(
  path: string,
  source: string,
  input: AsyncIterable<Buffer | string>,
) {
  let size = await stat(path)
    .then((info) => info.size)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
      return 0;
    });
  for await (const line of boundedLines(input)) {
    const record = line ? parseDiagnostic(line, source) : undefined;
    if (!record) {
      continue;
    }
    const data =
      JSON.stringify({
        ...record,
        diagnosticsVersion,
        diagnosticsSource: source,
      }) + "\n";
    const bytes = Buffer.byteLength(data);
    if (size + bytes > rotationBytes) {
      await rename(path, path + ".1");
      size = 0;
    }
    await appendFile(path, data, { mode: 0o600 });
    size += bytes;
  }
}
