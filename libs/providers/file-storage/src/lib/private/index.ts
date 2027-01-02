import { constants, existsSync } from "node:fs";
import {
  mkdir,
  open,
  realpath,
  unlink,
  type FileHandle,
} from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { linkStoredFile } from "../local";

const chunkSize = 64 * 1024;
const apiDirectory = findApiDirectory();

function findApiDirectory() {
  let directory = __dirname;
  while (!existsSync(path.join(directory, "nx.json"))) {
    const parent = path.dirname(directory);
    if (parent === directory) {
      return undefined;
    }
    directory = parent;
  }
  return path.join(directory, "apps", "api");
}

async function assertOutsidePublicStorage(root: string) {
  const cwd = process.cwd();
  const candidates = new Set([
    path.join(cwd, "public"),
    path.join(cwd, "apps", "api", "public"),
  ]);
  if (apiDirectory) {
    candidates.add(path.join(apiDirectory, "public"));
  }
  for (const candidate of candidates) {
    let publicRoot: string;
    try {
      publicRoot = await realpath(candidate);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        continue;
      }
      throw error;
    }
    const relative = path.relative(publicRoot, root);
    const outside =
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative);
    if (!outside) {
      throw new Error(
        "Configuration error. Private storage resolves inside public storage",
      );
    }
  }
}

interface IOpenFile {
  id: string;
  size: number;
  digest?: string;
  signal: AbortSignal;
}

export class PrivateDirectory {
  private async location(id: string) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
      throw new Error("Validation error. Invalid protected file id");
    }
    const folder =
      process.env.FILE_STORAGE_PRIVATE_DIRECTORY ??
      (apiDirectory && path.join(apiDirectory, "private"));
    if (
      !folder ||
      !path.isAbsolute(folder) ||
      path.normalize(folder).split(path.sep).includes("public")
    ) {
      throw new Error(
        "Configuration error. Choose an absolute private directory outside public storage",
      );
    }
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const root = await realpath(folder);
    if (root.split(path.sep).includes("public")) {
      throw new Error(
        "Configuration error. Private storage resolves inside public storage",
      );
    }
    await assertOutsidePublicStorage(root);
    return path.join(root, id);
  }

  private async openFile(id: string, size: number) {
    const file = await open(
      await this.location(id),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size !== size) {
        throw new Error(
          "Conflict error. Protected file size differs from its metadata",
        );
      }
      return file;
    } catch (error) {
      await file.close();
      throw error;
    }
  }

  private async verify(
    file: FileHandle,
    size: number,
    digest: string,
    signal: AbortSignal,
  ) {
    const hash = createHash("sha256");
    const single = size > 0 && size <= chunkSize;
    const chunk = new Uint8Array(Math.min(size, chunkSize));
    let position = 0;
    while (position < size) {
      signal.throwIfAborted();
      const length = Math.min(chunk.length, size - position);
      const offset = single ? position : 0;
      const { bytesRead } = await file.read(chunk, offset, length, position);
      if (!bytesRead) {
        break;
      }
      hash.update(chunk.subarray(offset, offset + bytesRead));
      position += bytesRead;
    }
    signal.throwIfAborted();
    if (
      position !== size ||
      hash.digest("hex") !== digest ||
      (await file.stat()).size !== size
    ) {
      throw new Error(
        "Conflict error. Protected file checksum differs from its metadata",
      );
    }
    return single ? chunk : undefined;
  }

  async open(input: IOpenFile) {
    const { id, size, digest, signal } = input;
    signal.throwIfAborted();
    const file = await this.openFile(id, size);
    try {
      const verifiedBytes =
        digest === undefined
          ? undefined
          : await this.verify(file, size, digest, signal);
      signal.throwIfAborted();
      return {
        verifiedBytes,
        close: () => file.close(),
        stream: (start: number, end: number) =>
          this.stream(file, start, end, signal),
      };
    } catch (error) {
      await file.close();
      throw error;
    }
  }

  private stream(
    file: FileHandle,
    start: number,
    end: number,
    signal: AbortSignal,
  ) {
    let position = start;
    let closing: Promise<void> | undefined;
    const close = () => {
      signal.removeEventListener("abort", abort);
      closing ??= file.close();
      return closing;
    };
    let controller: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>>;
    const abort = () => {
      controller.error(signal.reason);
      void close().catch(() => undefined);
    };
    return new ReadableStream<Uint8Array<ArrayBuffer>>(
      {
        start(current) {
          controller = current;
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) {
            abort();
          }
        },
        async pull(current) {
          try {
            const length = Math.min(chunkSize, end - position + 1);
            if (length <= 0) {
              current.close();
              await close();
              return;
            }
            const chunk = new Uint8Array(length);
            const { bytesRead } = await file.read(chunk, 0, length, position);
            if (closing) {
              return;
            }
            if (!bytesRead) {
              throw new Error("Protected file changed during delivery");
            }
            position += bytesRead;
            current.enqueue(chunk.subarray(0, bytesRead));
            if (position > end) {
              current.close();
              await close();
            }
          } catch {
            await close().catch(() => undefined);
            current.error(new Error("Protected file could not be read"));
          }
        },
        cancel: close,
      },
      { highWaterMark: 0 },
    );
  }

  async read(id: string, digest: string, size: number) {
    const file = await this.openFile(id, size);
    try {
      const bytes = await file.readFile();
      if (createHash("sha256").update(bytes).digest("hex") !== digest) {
        throw new Error(
          "Conflict error. Protected file checksum differs from its metadata",
        );
      }
      return bytes;
    } finally {
      await file.close();
    }
  }

  async write(
    id: string,
    bytes: Buffer,
    digest: string,
    onCreate?: (undo: () => Promise<void>) => void,
  ) {
    const destination = await this.location(id);
    const temporary = destination + "." + randomUUID();
    const file = await open(temporary, "wx", 0o600);
    try {
      try {
        await file.writeFile(bytes);
        await file.sync();
      } finally {
        await file.close();
      }
      try {
        await linkStoredFile(temporary, destination, onCreate);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
          throw error;
        }
        // Retry a migration interrupted between the durable write and metadata insert.
        await this.read(id, digest, bytes.length);
      }
    } finally {
      await unlink(temporary);
    }
    // Persist the directory entry before PostgreSQL can commit metadata pointing to it.
    const folder = await open(path.dirname(destination), constants.O_RDONLY);
    try {
      await folder.sync();
    } finally {
      await folder.close();
    }
  }

  async remove(id: string) {
    await unlink(await this.location(id));
  }
}
