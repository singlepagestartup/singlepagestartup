import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  linkStoredFile,
  PrivateDirectory,
  Provider,
} from "@sps/providers-file-storage";
import {
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  FILE_STORAGE_FOLDER,
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  FILE_STORAGE_PROVIDER,
  FILE_STORAGE_STATIC_FOLDER,
} from "@sps/shared-utils";
import {
  publicationImageDirectory,
  publicPublicationImagePath,
} from "@sps/file-storage/models/file/sdk/model";
import type { Service } from "..";
import type { PublicUpload } from "../../startup/public-upload";

const snapshotFile = z.object({
  id: z.uuid(),
  slug: z.string().optional(),
  file: z.string().min(1),
  size: z.number().int().nonnegative().nullish(),
  privateDigest: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullish(),
});
type SnapshotFile = z.infer<typeof snapshotFile>;

const limit = Math.max(FILE_STORAGE_MAX_UPLOAD_BYTES, 100 * 1024 * 1024);
const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

export class SnapshotFiles {
  private readonly storage = new PrivateDirectory();

  constructor(
    private readonly service: Service,
    private readonly upload: PublicUpload,
  ) {}

  private record(value: Record<string, unknown>) {
    const row = snapshotFile.parse(value);
    if (row.privateDigest || row.file.startsWith("private:")) {
      if (
        !row.privateDigest ||
        row.file !== "private:" + row.id ||
        row.size == null ||
        row.size > limit
      ) {
        throw new Error("Validation error. Inconsistent private File snapshot");
      }
    }
    return row;
  }

  private async directory(directory: string, create: boolean) {
    if (create) await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const root = await fs.realpath(directory);
    if (
      !(await fs.lstat(directory)).isDirectory() ||
      root.split(path.sep).includes("public")
    ) {
      throw new Error(
        "Validation error. Snapshot objects require a private directory",
      );
    }
    return root;
  }

  private async read(filename: string) {
    const handle = await fs.open(
      filename,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > limit)
        throw new Error("Validation error. Invalid snapshot object");
      const bytes = await handle.readFile();
      if (bytes.length !== stat.size)
        throw new Error(
          "Conflict error. Snapshot object changed during transfer",
        );
      return bytes;
    } finally {
      await handle.close();
    }
  }

  private match(actual: Buffer, expected: Buffer) {
    if (!actual.equals(expected))
      throw new Error("Conflict error. Stored File differs from the snapshot");
  }

  // Publish only a complete object. A retry may reuse identical bytes, never replace them.
  private async write(
    filename: string,
    bytes: Buffer,
    rollback?: Array<() => Promise<void>>,
  ) {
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
        await linkStoredFile(
          temporary,
          filename,
          rollback && ((undo) => rollback.push(undo)),
        );
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        this.match(await this.read(filename), bytes);
      }
    } finally {
      await fs.unlink(temporary);
    }
  }

  private async localPath(row: SnapshotFile, create: boolean) {
    const relative = row.file.replace(/^\/?(?:public\/)?/, "");
    const directory = path.dirname(relative);
    const allowed = [
      FILE_STORAGE_STATIC_FOLDER,
      FILE_STORAGE_FOLDER.replace(/^\/+|\/+$/g, ""),
      path.dirname(publicationImageDirectory),
      publicationImageDirectory,
    ];
    if (
      !allowed.includes(directory) ||
      relative
        .split("/")
        .some((part) => !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part)) ||
      (directory === publicationImageDirectory &&
        "/public/" + relative !== publicPublicationImagePath(row.id))
    ) {
      throw new Error("Validation error. Invalid public File snapshot path");
    }

    // The CLI runs from either the workspace root or apps/api. Match the reader's lookup order.
    let destination: string | undefined;
    const publicRoot = path.join(process.cwd(), "public");
    for (const root of [
      publicRoot,
      path.join(process.cwd(), "apps/api/public"),
    ]) {
      try {
        if (!(await fs.lstat(root)).isDirectory())
          throw new Error("Validation error. Invalid public File root");
        const base = await fs.realpath(root);
        destination = base;
        const filename = path.join(base, relative);
        if ((await fs.realpath(filename)) !== filename)
          throw new Error("Validation error. Invalid public File link");
        return filename;
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    }
    if (!create)
      throw Object.assign(
        new Error("Not Found error. Missing public File object"),
        { code: "ENOENT" },
      );
    if (!destination) {
      await fs.mkdir(publicRoot, { recursive: true });
      destination = await fs.realpath(publicRoot);
    }
    // Never create a directory beneath a symlink supplied by a previous import.
    for (const part of directory.split("/")) {
      destination = path.join(destination, part);
      await fs.mkdir(destination, { recursive: true });
      if (!(await fs.lstat(destination)).isDirectory())
        throw new Error("Validation error. Invalid public File directory");
    }
    return path.join(destination, path.basename(relative));
  }

  async verify(record: Record<string, unknown>) {
    for (const row of this.objects([record])) await this.source(row);
  }

  // Publication images and bundled assets may live outside the upload provider.
  async removeLocal(record: Record<string, unknown>) {
    const rollback = consistencyContext.getStore()?.rollbackEffects;
    if (!rollback)
      throw new Error("Internal error. File cleanup requires a transaction");
    const row = this.record(record);
    if (/^https?:\/\//i.test(row.file)) return;
    try {
      const filename = await this.localPath(row, false);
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

  private async source(row: SnapshotFile) {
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
    return this.read(await this.localPath(row, false));
  }

  private *objects(records: readonly Record<string, unknown>[]) {
    for (const record of records) {
      const row = this.record(record);
      // External URLs are references only. Never fetch a URL supplied by metadata.
      if (
        /^https?:\/\//i.test(row.file) &&
        !this.upload.storedObject(row.file)?.expectedUrl
      )
        continue;
      yield row;
    }
  }

  async export(directory: string, records: readonly Record<string, unknown>[]) {
    const root = await this.directory(directory, true);
    for (const row of this.objects(records)) {
      await this.write(
        path.join(root, row.id + ".bin"),
        await this.source(row),
      );
    }
  }

  private async restoreRemote(
    row: SnapshotFile,
    bytes: Buffer,
    rollback: Array<() => Promise<void>>,
  ) {
    const object = this.upload.storedObject(row.file);
    if (object?.expectedUrl) {
      const provider = new Provider({
        type: FILE_STORAGE_PROVIDER,
        folder: FILE_STORAGE_FOLDER,
      });
      const previous = await provider.getFile({ name: object.name });
      if (!previous) {
        const url = await provider.uploadFile({
          file: new File([new Uint8Array(bytes)], object.name),
          options: {
            fileName: object.name.slice(0, object.name.lastIndexOf(".")),
          },
        });
        const digest = createHash("sha256").update(bytes).digest("hex");
        rollback.push(async () => {
          const stored = await provider.getFile({ name: object.name });
          if (!stored) return;
          const original = Buffer.isBuffer(stored)
            ? stored
            : Buffer.from(await stored.arrayBuffer());
          if (createHash("sha256").update(original).digest("hex") === digest)
            await provider.deleteFile({ name: object.name, expectedUrl: url });
        });
        if (url !== object.expectedUrl)
          throw new Error("Conflict error. File provider URL changed");
      }
    }
    this.match(await this.source(row), bytes);
  }

  private async restore(
    row: SnapshotFile,
    bytes: Buffer,
    rollback: Array<() => Promise<void>>,
  ) {
    if (row.privateDigest) {
      if (
        row.size !== bytes.length ||
        createHash("sha256").update(bytes).digest("hex") !== row.privateDigest
      ) {
        throw new Error("Conflict error. Protected snapshot checksum mismatch");
      }
      try {
        this.match(await this.source(row), bytes);
      } catch (error) {
        if (!isMissing(error)) throw error;
        await this.storage.write(row.id, bytes, row.privateDigest, (undo) =>
          rollback.push(undo),
        );
      }
    } else if (/^https?:\/\//i.test(row.file)) {
      await this.restoreRemote(row, bytes, rollback);
    } else {
      await this.write(await this.localPath(row, true), bytes, rollback);
    }
  }

  async import(directory: string, records: readonly Record<string, unknown>[]) {
    if (!records.length) return;
    const root = await this.directory(directory, false);
    const run = async () => {
      const rollback = consistencyContext.getStore()?.rollbackEffects;
      if (!rollback)
        throw new Error(
          "Internal error. File snapshot import requires a transaction",
        );
      for (const row of this.objects(records)) {
        await this.service.repository.withPublicObjectLock(
          this.upload.storedObject(row.file)?.name ?? row.file,
          async () => {
            if (
              row.privateDigest ||
              row.file.includes(publicationImageDirectory + "/")
            ) {
              await this.service.repository.requireSnapshotIdentity(row);
            }
            const bytes = await this.read(path.join(root, row.id + ".bin"));
            await this.restore(row, bytes, rollback);
          },
        );
      }
    };
    return consistencyContext.getStore()?.database
      ? run()
      : withConsistencyTransaction(this.service.repository.db, run);
  }
}
