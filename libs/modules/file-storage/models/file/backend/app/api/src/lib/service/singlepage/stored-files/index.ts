import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  linkStoredFile,
  PrivateDirectory,
  Provider,
} from "@sps/providers-file-storage";
import { consistencyContext } from "@sps/shared-backend-api";
import {
  FILE_STORAGE_FOLDER,
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  FILE_STORAGE_PROVIDER,
  FILE_STORAGE_STATIC_FOLDER,
} from "@sps/shared-utils";
import {
  publicationImageDirectory,
  publicationDownloadDirectory,
  publicPublicationImagePath,
  publicPublicationVideoId,
  publicPublicationDownloadId,
  publicationVideoDirectory,
} from "@sps/file-storage/models/file/sdk/model";
import type { Service } from "..";
import type { PublicUpload } from "../../startup/public-upload";

const storedFile = z.object({
  id: z.uuid(),
  slug: z.string().optional(),
  file: z.string().min(1),
  size: z.number().int().nonnegative().nullish(),
  privateDigest: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullish(),
});
type StoredFile = z.infer<typeof storedFile>;

const limit = Math.max(FILE_STORAGE_MAX_UPLOAD_BYTES, 100 * 1024 * 1024);
const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

export class StoredFiles {
  private readonly storage = new PrivateDirectory();

  constructor(
    private readonly service: Service,
    private readonly upload: PublicUpload,
  ) {}

  private record(value: Record<string, unknown>) {
    const row = storedFile.parse(value);
    if (row.privateDigest || row.file.startsWith("private:")) {
      if (
        !row.privateDigest ||
        row.file !== "private:" + row.id ||
        row.size == null ||
        row.size > limit
      ) {
        throw new Error("Validation error. Inconsistent private File metadata");
      }
    }
    return row;
  }

  private async read(filename: string) {
    const handle = await fs.open(
      filename,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > limit)
        throw new Error("Validation error. Invalid stored object");
      const bytes = await handle.readFile();
      if (bytes.length !== stat.size)
        throw new Error("Conflict error. Stored object changed while reading");
      return bytes;
    } finally {
      await handle.close();
    }
  }

  private match(actual: Buffer, expected: Buffer) {
    if (!actual.equals(expected))
      throw new Error(
        "Conflict error. Stored File differs from its original content",
      );
  }

  // Publish only a complete object. A retry may reuse identical bytes, never replace them.
  private async write(filename: string, bytes: Buffer) {
    const temporary = filename + "." + randomUUID();
    const handle = await fs.open(temporary, "wx", 0o600);
    try {
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      try {
        await linkStoredFile(temporary, filename);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        this.match(await this.read(filename), bytes);
      }
    } finally {
      await fs.unlink(temporary);
    }
  }

  private async localPath(row: StoredFile) {
    const relative = row.file.replace(/^\/?(?:public\/)?/, "");
    const directory = path.dirname(relative);
    const allowed = [
      FILE_STORAGE_STATIC_FOLDER,
      FILE_STORAGE_FOLDER.replace(/^\/+|\/+$/g, ""),
      path.dirname(publicationImageDirectory),
      publicationImageDirectory,
      publicationDownloadDirectory,
      publicationVideoDirectory,
    ];
    if (
      !allowed.includes(directory) ||
      relative
        .split("/")
        .some((part) => !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part)) ||
      (directory === publicationImageDirectory &&
        "/public/" + relative !== publicPublicationImagePath(row.id)) ||
      (directory === publicationDownloadDirectory &&
        publicPublicationDownloadId("/public/" + relative) !== row.id) ||
      (directory === publicationVideoDirectory &&
        publicPublicationVideoId("/public/" + relative) !== row.id)
    ) {
      throw new Error("Validation error. Invalid public File metadata path");
    }

    // The CLI runs from either the workspace root or apps/api. Match the reader's lookup order.
    const publicRoot = path.join(process.cwd(), "public");
    for (const root of [
      publicRoot,
      path.join(process.cwd(), "apps/api/public"),
    ]) {
      try {
        if (!(await fs.lstat(root)).isDirectory())
          throw new Error("Validation error. Invalid public File root");
        const base = await fs.realpath(root);
        const filename = path.join(base, relative);
        if ((await fs.realpath(filename)) !== filename)
          throw new Error("Validation error. Invalid public File link");
        return filename;
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    }
    throw Object.assign(
      new Error("Not Found error. Missing public File object"),
      { code: "ENOENT" },
    );
  }

  async verify(record: Record<string, unknown>) {
    const row = this.record(record);
    // External URLs are references only. Never fetch a URL supplied by metadata.
    if (
      /^https?:\/\//i.test(row.file) &&
      !this.upload.storedObject(row.file)?.expectedUrl
    )
      return;
    await this.source(row);
  }

  // Keep the bytes until the enclosing transaction commits.
  async removeLocal(record: Record<string, unknown>) {
    const rollback = consistencyContext.getStore()?.rollbackEffects;
    if (!rollback)
      throw new Error("Internal error. File cleanup requires a transaction");
    const row = this.record(record);
    if (/^https?:\/\//i.test(row.file)) return;
    try {
      if (row.privateDigest) {
        const digest = row.privateDigest;
        const bytes = await this.storage.read(row.id, digest, row.size!);
        await this.storage.remove(row.id);
        rollback.push(() => this.storage.write(row.id, bytes, digest));
        return;
      }
      const filename = await this.localPath(row);
      if (
        await this.service.repository.referencesPublicObject(
          path.basename(filename),
        )
      )
        return;
      const bytes = await this.read(filename);
      await fs.unlink(filename);
      rollback.push(() => this.write(filename, bytes));
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }

  private async source(row: StoredFile) {
    if (row.privateDigest)
      return this.storage.read(row.id, row.privateDigest, row.size!);
    if (/^https?:\/\//i.test(row.file)) {
      const object = this.upload.storedObject(row.file);
      if (!object?.expectedUrl)
        throw new Error("Validation error. Unmanaged File object");
      const provider = new Provider({
        type: FILE_STORAGE_PROVIDER,
        folder: FILE_STORAGE_FOLDER,
      });
      const data = await provider.getFile({ name: object.name });
      if (!data)
        throw new Error("Not Found error. Missing provider File object");
      const bytes = Buffer.isBuffer(data)
        ? data
        : Buffer.from(await data.arrayBuffer());
      if (bytes.length > limit)
        throw new Error("Validation error. Invalid provider File size");
      return bytes;
    }
    return this.read(await this.localPath(row));
  }
}
