import { createHash, randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { PrivateDirectory } from "@sps/providers-file-storage";
import {
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";
import {
  getFileByteRange,
  getPrivateFileContentHeaders,
  getPrivateFileResponseHeaders,
  isInlinePrivateFileType,
  logger,
} from "@sps/backend-utils";
import { Table } from "@sps/file-storage/models/file/backend/repository/database";
import {
  activeRecord,
  consistencyContext,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import type { Repository } from "../../../repository";

interface IPrivateUpload {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  legacyOriginId?: string;
  variant?: string;
}

interface IPrivateFileLookup {
  id: string;
  digest?: string;
  mimeType?: string;
  maxBytes?: number;
  variant?: string;
}

export interface IPrivateContentRequest extends IPrivateFileLookup {
  name?: string;
  request: Request;
}

const privateFileTypes = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/wav",
  "text/plain",
]);

export class PrivateContent {
  private readonly directory = new PrivateDirectory();
  constructor(private readonly repository: Repository) {}

  async write(input: IPrivateUpload) {
    if (!privateFileTypes.has(input.mimeType)) {
      throw new Error("Validation error. Unsupported private file type");
    }
    return this.store(input);
  }

  writeAttachment(input: IPrivateUpload) {
    if (privateFileTypes.has(input.mimeType)) {
      return this.store(input);
    }
    return this.store({ ...input, mimeType: "application/octet-stream" });
  }

  async writeMedia(
    input: Pick<IPrivateUpload, "name" | "bytes"> & { variant: string },
  ) {
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(
      input.bytes.subarray(0, 8192),
    ).catch(() => undefined);
    const detectedType =
      detected?.mime === "audio/vnd.wave" ? "audio/wav" : detected?.mime;
    let mimeType = "application/octet-stream";
    if (detectedType && isInlinePrivateFileType(detectedType)) {
      mimeType = detectedType;
    }
    return this.store({ ...input, mimeType });
  }

  writeKnowledgeMaterial(
    input: Pick<IPrivateUpload, "name" | "bytes" | "mimeType">,
  ) {
    return this.store({ ...input, variant: "knowledge-material" });
  }

  writeOpaque(input: Pick<IPrivateUpload, "name" | "bytes">) {
    return this.store({ ...input, mimeType: "application/octet-stream" }, true);
  }

  private async store(input: IPrivateUpload, allowEmpty = false) {
    const name = input.name.trim();
    const bytes = Buffer.from(input.bytes);
    if (!name || name.length > 180 || /[\x00-\x1f\x7f/\\]/.test(name)) {
      throw new Error("Validation error. Invalid private file name");
    }
    if (
      (!bytes.length && !allowEmpty) ||
      bytes.length > FILE_STORAGE_MAX_UPLOAD_BYTES
    ) {
      throw new Error("Validation error. Private file size is out of range");
    }
    const digest = createHash("sha256").update(bytes).digest("hex");
    const id = randomUUID();
    await this.directory.write(id, bytes, digest);
    try {
      const [file] = await this.repository.db
        .insert(Table)
        .values({
          id,
          file: `private:${id}`,
          slug: `private-${id}`,
          adminTitle: name,
          size: bytes.length,
          mimeType: input.mimeType,
          privateDigest: digest,
          legacyOriginId: input.legacyOriginId,
          variant: input.variant,
        })
        .returning({ createdAt: Table.createdAt });
      consistencyContext
        .getStore()
        ?.rollbackEffects?.push(() => this.directory.remove(id));
      return {
        id,
        name,
        size: bytes.length,
        mimeType: input.mimeType,
        variant: input.variant ?? "default",
        digest,
        legacyOriginId: input.legacyOriginId ?? null,
        createdAt: file.createdAt,
      };
    } catch (error) {
      await this.directory.remove(id);
      throw error;
    }
  }

  async metadataByIds(ids: string[], options?: { lock?: boolean }) {
    if (!ids.length) {
      return [];
    }
    await trackRepositoryRead(Table, this.repository.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const query = this.repository.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          inArray(Table.id, ids),
          isNotNull(Table.privateDigest),
        ),
      );
    if (options?.lock) {
      return query.orderBy(asc(Table.id)).for("key share");
    }
    return query;
  }

  async count() {
    await trackRepositoryRead(Table, this.repository.db);
    const [result] = await this.repository.db
      .select({ count: count() })
      .from(Table)
      .where(and(activeRecord(Table), isNotNull(Table.privateDigest)));
    return result.count;
  }

  private async findMetadata(input: IPrivateFileLookup) {
    await trackRepositoryRead(Table, this.repository.db, {
      and: [{ column: "id", method: "eq", value: input.id }],
    });
    const [file] = await this.repository.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, input.id),
          isNotNull(Table.privateDigest),
          input.digest !== undefined
            ? eq(Table.privateDigest, input.digest)
            : undefined,
          input.mimeType !== undefined
            ? eq(Table.mimeType, input.mimeType)
            : undefined,
          input.variant !== undefined
            ? eq(Table.variant, input.variant)
            : undefined,
          input.maxBytes !== undefined
            ? lte(Table.size, input.maxBytes)
            : undefined,
        ),
      );
    if (
      !file ||
      !file.privateDigest ||
      file.size === null ||
      file.size < 0 ||
      !file.mimeType
    ) {
      return null;
    }
    return {
      ...file,
      privateDigest: file.privateDigest,
      size: file.size,
      mimeType: file.mimeType,
    };
  }

  async response(input: IPrivateContentRequest) {
    const { request } = input;
    const noStore = getPrivateFileResponseHeaders();
    if (request.method !== "GET" && request.method !== "HEAD") {
      noStore.set("Allow", "GET, HEAD");
      return new Response(null, { status: 405, headers: noStore });
    }
    if (!UUID_VALUE_REGEX.test(input.id)) {
      return new Response(null, { status: 404, headers: noStore });
    }
    try {
      const file = await this.findMetadata(input);
      if (!file) {
        return new Response(null, { status: 404, headers: noStore });
      }
      const head = request.method === "HEAD";
      const range =
        head || request.headers.has("If-Range")
          ? undefined
          : getFileByteRange(request.headers.get("Range"), file.size);
      const headers = getPrivateFileContentHeaders(
        input.name || file.adminTitle,
        file.mimeType,
      );
      const opened = await this.directory.open({
        id: file.id,
        size: file.size,
        digest: head ? undefined : file.privateDigest,
        signal: request.signal,
      });
      if (range === "unsatisfiable") {
        await opened.close();
        headers.set("Content-Range", `bytes */${file.size}`);
        headers.set("Content-Length", "0");
        return new Response(null, { status: 416, headers });
      }
      if (range) {
        headers.set(
          "Content-Range",
          `bytes ${range.start}-${range.end}/${file.size}`,
        );
        headers.set("Content-Length", String(range.end - range.start + 1));
        return new Response(opened.stream(range.start, range.end), {
          status: 206,
          headers,
        });
      }
      headers.set("Content-Length", String(file.size));
      if (head || file.size === 0) {
        await opened.close();
        return new Response(null, { headers });
      }
      return new Response(opened.stream(0, file.size - 1), { headers });
    } catch (error) {
      if (request.signal.aborted) {
        return new Response(null, { status: 499, headers: noStore });
      }
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return new Response(null, { status: 404, headers: noStore });
      }
      logger.error("Protected file could not be served", error);
      return new Response(null, { status: 500, headers: noStore });
    }
  }

  async findById(input: IPrivateFileLookup) {
    const file = await this.findMetadata(input);
    if (!file) {
      return null;
    }
    const bytes = await this.directory.read(
      file.id,
      file.privateDigest,
      file.size,
    );
    return {
      id: file.id,
      name: file.adminTitle,
      mimeType: file.mimeType,
      size: file.size,
      digest: file.privateDigest,
      bytes,
      createdAt: file.createdAt,
      legacyOriginId: file.legacyOriginId,
    };
  }

  async findByLegacyOrigin(origin: string) {
    await trackRepositoryRead(Table, this.repository.db, {
      and: [{ column: "legacyOriginId", method: "eq", value: origin }],
    });
    const [file] = await this.repository.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.legacyOriginId, origin),
          isNotNull(Table.privateDigest),
        ),
      );
    return file ? this.findById(file) : null;
  }

  async delete(input: { id: string; variant?: string }) {
    const effects = consistencyContext.getStore()?.rollbackEffects;
    let backup;
    const where = and(
      eq(Table.id, input.id),
      isNotNull(Table.privateDigest),
      input.variant ? eq(Table.variant, input.variant) : undefined,
    );
    if (effects) {
      // This is an owning cleanup operation, and its rollback must include
      // a hidden private object even though normal readers cannot see it.
      await trackRepositoryRead(Table, this.repository.db, {
        and: [{ column: "id", method: "eq", value: input.id }],
      });
      const [file] = await this.repository.db
        .select({ size: Table.size, digest: Table.privateDigest })
        .from(Table)
        .where(where)
        .for("update");
      if (file) {
        if (!file.digest || file.size === null)
          throw new Error("Conflict error. Missing protected File metadata");
        backup = {
          digest: file.digest,
          bytes: await this.directory.read(input.id, file.digest, file.size),
        };
      }
    }
    const [row] = await this.repository.db
      .delete(Table)
      .where(where)
      .returning({ id: Table.id });
    if (row) {
      await this.directory.remove(row.id);
      if (backup) {
        const { bytes, digest } = backup;
        effects?.push(() => this.directory.write(row.id, bytes, digest));
      }
    }
  }
}
