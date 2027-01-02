import { Service as PublicationContent } from "../startup/publication-content";
import {
  type IReadProjection,
  consistencyContext,
  withConsistencySnapshot,
  withRecordReadScope,
  CRUDService,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { createModules } from "@sps/file-storage/backend/app/api/src/lib/modules";
import "reflect-metadata";
import {
  PrivateContent,
  type IPrivateContentRequest,
} from "../startup/private-content";
import { PublicUpload } from "../startup/public-upload";
import { StoredFiles } from "../startup/stored-files";
import { injectFromBase, injectable } from "inversify";

import { fetchOutboundUrl, getHttpErrorType, logger } from "@sps/backend-utils";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { deflate } from "pako";
import QueryString from "qs";
import { Table } from "@sps/file-storage/models/file/backend/repository/database";
import path from "path";
import {
  publicationPhotoMimeTypes,
  isLegacyOrderReceipt,
  publicationImageDirectory,
  publicationVideoDirectory,
  publicationDownloadDirectory,
  publicPublicationDownloadId,
  publicPublicationDownloadPath,
  publicationVideoMaxBytes,
  publicPublicationVideoId,
  publicPublicationVideoPath,
  publicationImageFileLimits,
  publicPublicationImageId,
  publicPublicationImagePath,
  route,
} from "@sps/file-storage/models/file/sdk/model";
import {
  AWS_S3_BUCKET_NAME,
  createMemoryCache,
  PUBLIC_READ_CACHE_MAX_SIZE,
  PUBLIC_READ_CACHE_TTL_MS,
  FILE_STORAGE_FOLDER,
  FILE_STORAGE_STATIC_FOLDER,
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  FILE_STORAGE_PROVIDER,
  HOST_SERVICE_URL,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";
import { Provider } from "@sps/providers-file-storage";
import fs from "fs/promises";
import type { Repository, TCommerceReceiptGuard } from "../../repository";

interface IBulkFileRecord {
  id?: string;
  data: Record<string, unknown>;
  upload?: Parameters<PublicUpload["create"]>[0]["upload"];
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  mediaTypeProjection(alias: string) {
    return this.repository.mediaTypeProjection(
      alias,
    ) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "mimeType">
    >;
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    file: typeof Table.$inferSelect,
  ) {
    if (await this.isProtectedPublicReceipt(file)) {
      throw new Error("Not Found error. File not found");
    }
    if (
      action === "destroy" &&
      (file.variant === "publication-inline-image" ||
        file.variant === "publication-inline-video" ||
        file.variant === "publication-inline-download") &&
      (await this.repository.hasFileReferences(file.id))
    ) {
      throw new Error(
        "Conflict error. The publication file is still referenced",
      );
    }
    if (action === "delete")
      await this.repository.invalidateAttachments?.(file.id);
    // The locked row still has the digest that the public response omits.
    if (action === "restore")
      await new StoredFiles(this, this.publicUpload).verify(file);
  }

  declare repository: Repository;

  get publicationContent() {
    return new PublicationContent(this);
  }

  get privateContent() {
    return new PrivateContent(this.repository);
  }

  private assertPublicMetadata(data?: Record<string, unknown>) {
    if (!data) {
      return;
    }
    if (
      Object.hasOwn(data, "privateDigest") ||
      Object.hasOwn(data, "legacyOriginId") ||
      data.variant === "protected" ||
      data.variant === "publication-protected"
    ) {
      throw new Error("Permission error. Use the private file operation");
    }
  }

  private get publicUpload() {
    return new PublicUpload(this);
  }

  createUpload(input: Parameters<PublicUpload["create"]>[0]) {
    this.assertPublicMetadata(input.metadata);
    return this.publicUpload.create(input);
  }

  replaceUpload(id: string, input: Parameters<PublicUpload["replace"]>[1]) {
    this.assertPublicMetadata(input.metadata);
    return this.publicUpload.replace(id, input);
  }

  updatePublicMetadata(id: string, data: Record<string, unknown>) {
    this.assertPublicMetadata(data);
    return this.withFileLock(id, async () => {
      const current = await this.findById({ id });
      if (!current || (await this.isProtectedPublicReceipt(current))) {
        throw new Error("Not Found error. File not found");
      }
      const { file, ...metadata } = data;
      if (file !== undefined && file !== current.file) {
        throw new Error(
          "Validation error. Replacing a file requires an upload",
        );
      }
      return this.update({ id, data: metadata });
    });
  }

  async findOrCreateUpload(input: {
    metadata?: Record<string, unknown>;
    upload?: Parameters<PublicUpload["create"]>[0]["upload"];
  }) {
    this.assertPublicMetadata(input.metadata);
    const slug = input.metadata?.slug;
    if (typeof slug !== "string" || !slug.trim()) {
      throw new Error(
        "Validation error. Specify a slug to find or create a file",
      );
    }
    const lookup = async () => {
      const [existing] = await this.publicMetadata({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: slug }] },
        },
      });
      return existing;
    };
    const existing = await lookup();
    if (existing) {
      return { entity: existing, statusCode: 200 as const };
    }
    if (!input.upload) {
      throw new Error("Validation error. File is required");
    }
    try {
      const entity = await this.createUpload({
        upload: input.upload,
        metadata: input.metadata,
        requestId: "find-or-create:" + slug,
        recreateMissingRecord: true,
      });
      return { entity, statusCode: 201 as const };
    } catch (error) {
      if (getHttpErrorType(error).status !== 409) {
        throw error;
      }
      // Another request can hold the durable upload reservation for this slug.
      for (let attempt = 0; attempt < 40; attempt++) {
        const record = await lookup();
        if (record) {
          return { entity: record, statusCode: 200 as const };
        }
        await delay(50);
      }
      throw error;
    }
  }

  async bulkUploadRecords(
    operation: "create" | "update",
    items: IBulkFileRecord[],
  ) {
    for (const item of items) {
      this.assertPublicMetadata(item.data);
    }
    const completed: (typeof Table.$inferSelect)[] = [];
    try {
      for (const { id, data, upload } of items) {
        let record;
        if (operation === "create" && upload) {
          record = await this.createUpload({ upload, metadata: data });
        } else if (operation === "update" && id && upload) {
          record = await this.replaceUpload(id, { upload, metadata: data });
        } else if (operation === "update" && id) {
          record = await this.updatePublicMetadata(id, data);
        } else {
          throw new Error("Validation error. File or record ID is required");
        }
        if (!record) {
          throw new Error("Not Found error. File not found");
        }
        completed.push(record);
      }
    } catch (error) {
      let retained = completed.map(({ id }) => id);
      if (operation === "create") {
        // Rollback of a partial upload owns the new rows and objects outright.
        for (const id of [...retained].reverse()) {
          try {
            await this.withFileLock(id, async () => {
              const file = await this.findById({ id });
              if (!file) return;
              await this.purgeForMaintenance(id);
              await this.publicUpload.scheduleCleanup(file.file);
            });
            retained = retained.filter((createdId) => createdId !== id);
          } catch (cleanupError) {
            logger.error(
              "Failed to clean up a partial file upload",
              cleanupError,
            );
          }
        }
      }
      if (retained.length) {
        logger.error("File batch stopped with completed records", error);
        throw new Error(
          "Conflict error. File batch stopped after " +
            completed.length +
            " records. Completed record IDs: " +
            retained.join(", "),
        );
      }
      throw error;
    }
    return completed;
  }

  drainObjectCleanup() {
    return this.publicUpload.drain();
  }

  privateContentResponse(input: IPrivateContentRequest) {
    return this.privateContent.response(input);
  }

  async createPrivateFile(
    file: File,
    variant = "protected",
    downloadOnly = false,
  ) {
    if (file.size === 0 || file.size > FILE_STORAGE_MAX_UPLOAD_BYTES) {
      throw new Error("Validation error. Private file size is out of range");
    }
    const input = {
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      variant,
    };
    const stored = downloadOnly
      ? await this.privateContent.writeAttachment({
          ...input,
          mimeType: "application/octet-stream",
        })
      : await this.privateContent.writeMedia(input);
    return {
      id: stored.id,
      name: stored.name,
      size: stored.size,
      mimeType: stored.mimeType,
      variant: stored.variant,
      createdAt: stored.createdAt,
    };
  }

  configurePublicationImageScope(
    scope: NonNullable<Repository["publicationImageScope"]>,
  ) {
    this.repository.publicationImageScope = scope;
  }

  configureAttachmentInvalidation(invalidate: (id: string) => Promise<void>) {
    this.repository.invalidateAttachments = invalidate;
  }

  configureCommerceReceiptGuard(guard: TCommerceReceiptGuard) {
    this.repository.commerceReceiptGuard = guard;
  }

  async isProtectedPublicReceipt(
    file: Pick<typeof Table.$inferSelect, "id" | "file" | "adminTitle">,
  ) {
    return (
      isLegacyOrderReceipt(file) ||
      (await this.repository.commerceReceiptGuard?.([file]))?.has(file.id) ===
        true
    );
  }

  async publicMetadata(props: FindServiceProps) {
    const files = (await this.find(props)).filter(
      (file) => !isLegacyOrderReceipt(file),
    );
    return this.repository.withoutCommerceReceipts(files);
  }

  async findReadableMetadata(id: string, deleted = false) {
    if (!UUID_VALUE_REGEX.test(id)) {
      return;
    }
    const metadata = deleted
      ? await this.findById({ id, params: { deleted: "only" } })
      : await this.repository.metadataById(id);
    if (
      metadata &&
      "file" in metadata &&
      (typeof metadata.file !== "string" ||
        (await this.isProtectedPublicReceipt({
          id: metadata.id,
          file: metadata.file,
          adminTitle: metadata.adminTitle,
        })))
    ) {
      return;
    }
    return metadata;
  }

  async findReadableFile(id: string) {
    if (!UUID_VALUE_REGEX.test(id)) return;
    // The content endpoint requires the collection’s per-record read scope.
    const [file] = await this.find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: id }] },
        limit: 1,
      },
    });
    if (!file || file.file.startsWith("private:")) return;
    return file;
  }

  private guestAssetRecords(locations: string[]) {
    return withConsistencySnapshot(async () => {
      const records = await this.findStoredObjectMetadata(locations);
      if (!records.length || records.some(isLegacyOrderReceipt)) return [];
      // Multiple File records can refer to one object. Every alias must allow guest reads.
      const allowed = await withRecordReadScope(
        route,
        undefined,
        () => this.findStoredObjectMetadata(locations),
        true,
        this.repository.appAssembly,
      );
      if (allowed.length !== records.length) return [];
      const visible = await this.repository.withoutCommerceReceipts(records);
      return visible.length === records.length ? records : [];
    });
  }

  private readonly approvedImages = createMemoryCache({
    ttlMs: PUBLIC_READ_CACHE_TTL_MS,
    maxSize: PUBLIC_READ_CACHE_MAX_SIZE,
  });

  isStaticImage(name: string, type: string) {
    const folder = FILE_STORAGE_FOLDER.replace(/^\/+|\/+$/g, "");
    const directory = path.dirname(name);
    return (
      (directory === FILE_STORAGE_STATIC_FOLDER ||
        (!!folder && directory === folder)) &&
      !name.startsWith(`${publicationImageDirectory}${path.sep}`) &&
      /^image\/(?:webp|jpeg|png|avif|gif)$/.test(type)
    );
  }

  async openPublicAsset(name: string, readRevision?: () => number | undefined) {
    const relative = path.normalize(name);
    if (!name || relative.startsWith("..") || path.isAbsolute(relative)) return;
    for (const root of ["public", "apps/api/public"]) {
      try {
        const directory = await fs.realpath(root);
        const location = await fs.realpath(path.join(directory, relative));
        if (!location.startsWith(directory + path.sep)) return;
        const file = Bun.file(location);
        if (!(await file.exists())) continue;
        // Check the canonical path on every read. A new alias, file replacement
        // or a change delivered by Consistency requires a new guest decision.
        const revision =
          readRevision &&
          name === relative &&
          path.join(directory, relative) === location &&
          this.isStaticImage(relative, file.type)
            ? readRevision()
            : undefined;
        const key =
          revision === undefined
            ? undefined
            : JSON.stringify([location, file.size, file.lastModified]);
        if (key && this.approvedImages.peek<number>(key) === revision)
          return file;
        const records = await this.guestAssetRecords([
          relative,
          path.relative(directory, location),
        ]);
        if (!records.length) {
          if (key) this.approvedImages.del(key);
          return;
        }
        const publicationDirectories = [
          [
            publicationVideoDirectory,
            publicPublicationVideoId,
            "publication-inline-video",
          ],
          [
            publicationImageDirectory,
            publicPublicationImageId,
            "publication-inline-image",
          ],
          [
            publicationDownloadDirectory,
            publicPublicationDownloadId,
            "publication-inline-download",
          ],
        ] as const;
        for (const [directory, readId, variant] of publicationDirectories) {
          if (!relative.startsWith(directory + path.sep)) {
            continue;
          }
          const id = readId("/public/" + relative);
          if (
            !id ||
            !records.some((file) => file.id === id && file.variant === variant)
          ) {
            return undefined;
          }
        }
        if (key && revision === readRevision?.())
          this.approvedImages.set(key, revision);
        return file;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    return undefined;
  }

  storedObjectKey(location: string) {
    if (/^https?:\/\//i.test(location)) {
      return location;
    }
    return path.normalize(
      location.replace(/^\/+/, "").replace(/^public\//, ""),
    );
  }

  findStoredObjectMetadata(locations: string[]) {
    const candidates = [
      ...new Set(
        locations.flatMap((location) => {
          const key = this.storedObjectKey(location);
          if (/^https?:\/\//i.test(key)) {
            return [key];
          }
          return [location, key, `/${key}`, `public/${key}`, `/public/${key}`];
        }),
      ),
    ];
    if (!candidates.length) {
      return Promise.resolve([]);
    }
    return this.find({
      params: {
        filters: {
          and: [{ column: "file", method: "inArray", value: candidates }],
        },
      },
    });
  }

  imageGeneratorUrl(data: {
    variant: string;
    width?: number;
    height?: number;
  }) {
    const compressed = deflate(JSON.stringify(data));
    const query = QueryString.stringify({
      variant: data.variant,
      width: data.width ?? 500,
      height: data.height ?? 500,
      data: Buffer.from(compressed).toString("base64"),
    });
    return `${HOST_SERVICE_URL}/api/image-generator/image.png?${query}`;
  }

  async renderOrderReceipt(data: {
    variant: string;
    width?: number;
    height?: number;
  }) {
    const url = this.imageGeneratorUrl(data);
    const response = await fetchOutboundUrl(
      url,
      { signal: AbortSignal.timeout(30000) },
      {
        allowedUrl: url,
        maxResponseBytes: FILE_STORAGE_MAX_UPLOAD_BYTES,
        limitName: "order receipt",
      },
    );
    if (
      !response.ok ||
      response.headers.get("content-type")?.split(";")[0] !== "image/png"
    ) {
      throw new Error("Conflict error. Order receipt could not be rendered");
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  override lockRecord(id: string) {
    return this.repository.withFileLock(id, async (file) => {
      if (!file || file.deletedAt) return;
      if (file.privateDigest) {
        throw new Error(
          "Permission error. Protected content requires its owning operation",
        );
      }
      return super.lockRecord(id);
    });
  }

  async lock(ids: string[], mode: "key share" | "update" = "key share") {
    return (this.repository as Repository).lock(ids, mode);
  }

  withFileLock<T>(id: string, operation: () => Promise<T>) {
    return (this.repository as Repository).withFileLock(id, operation);
  }

  async readBytes(
    file: { file: string | null },
    options: { maxBytes?: number; timeoutMs?: number } = {},
  ) {
    const maxBytes = options.maxBytes ?? 100 * 1024 * 1024;
    if (!file.file) {
      throw new Error("Stored file has no location.");
    }
    if (/^https?:\/\//i.test(file.file)) {
      const response = await fetchOutboundUrl(
        file.file,
        { signal: AbortSignal.timeout(options.timeoutMs ?? 30000) },
        { maxResponseBytes: maxBytes, limitName: "stored file" },
      );

      if (!response.ok) {
        throw new Error(`Stored file could not be read: ${response.status}`);
      }

      const buffer = await response.arrayBuffer();

      return Buffer.from(buffer);
    }
    const relative = this.storedObjectKey(file.file);
    if (relative.startsWith("..")) {
      throw new Error("Validation error. Invalid file-storage path.");
    }
    for (const root of [
      path.join(process.cwd(), "public"),
      path.join(process.cwd(), "apps/api/public"),
    ]) {
      try {
        const directory = await fs.realpath(root);
        const location = await fs.realpath(path.join(directory, relative));
        if (!location.startsWith(directory + path.sep)) {
          throw new Error("Validation error. Invalid file-storage path.");
        }
        if ((await fs.stat(location)).size > maxBytes) {
          throw new Error(
            "Validation error. Stored file exceeds the byte-read limit.",
          );
        }
        return await fs.readFile(location);
      } catch (error: any) {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
    }
    throw new Error(
      "Not Found error. Stored file is missing from file storage.",
    );
  }

  async withdrawPublicReceipt(location: string, expectedDigest: string) {
    if (/^https?:\/\//i.test(location)) {
      const url = new URL(location);
      const visible = await this.isPublicReceiptVisible(url);
      if (!visible) {
        return;
      }
      const prefix = `/${FILE_STORAGE_FOLDER.replace(/^\/+|\/+$/g, "")}/`;
      const name = url.pathname.slice(prefix.length);
      if (
        FILE_STORAGE_PROVIDER !== "aws-s3" ||
        url.hostname !== `${AWS_S3_BUCKET_NAME}.s3.amazonaws.com` ||
        !url.pathname.startsWith(prefix) ||
        !/^[a-z0-9_.-]+$/i.test(name)
      ) {
        throw new Error(
          "Conflict error. Retire the legacy object at its storage provider and purge its CDN URL",
        );
      }
      const bytes = await this.readBytes({ file: location });
      this.verifyPublicReceipt(bytes, expectedDigest);
      const provider = new Provider({
        type: FILE_STORAGE_PROVIDER,
        folder: FILE_STORAGE_FOLDER,
      });
      await provider.deleteFile({ name });
      if (await this.isPublicReceiptVisible(url)) {
        throw new Error(
          "Conflict error. The old receipt URL still serves content",
        );
      }
      return;
    }

    const relative = this.storedObjectKey(location);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("Validation error. Invalid legacy receipt path");
    }
    const candidates: string[] = [];
    for (const root of [
      path.join(process.cwd(), "public"),
      path.join(process.cwd(), "apps/api/public"),
    ]) {
      const source = path.join(root, relative);
      try {
        const realRoot = await fs.realpath(root);
        const realSource = await fs.realpath(source);
        if (
          !realSource.startsWith(`${realRoot}${path.sep}`) ||
          (await fs.lstat(source)).isSymbolicLink()
        ) {
          throw new Error(
            "Conflict error. Legacy receipt must be a stored public file",
          );
        }
        this.verifyPublicReceipt(await fs.readFile(source), expectedDigest);
        candidates.push(source);
      } catch (error) {
        if ((error as NodeJS.ErrnoException | null)?.code !== "ENOENT") {
          throw error;
        }
      }
    }
    for (const source of candidates) {
      await fs.unlink(source);
    }
    for (const source of candidates) {
      const exists = await fs.access(source).then(
        () => true,
        () => false,
      );
      if (exists) {
        throw new Error(
          "Conflict error. The old receipt path still serves content",
        );
      }
    }
  }

  private verifyPublicReceipt(bytes: Uint8Array, expectedDigest: string) {
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== expectedDigest) {
      throw new Error(
        "Conflict error. The public receipt changed after its protected copy was checked",
      );
    }
  }

  private async isPublicReceiptVisible(url: URL) {
    const audit = new URL(url);
    audit.searchParams.set("receipt-audit", String(Date.now()));
    for (const current of [url, audit]) {
      const response = await fetchOutboundUrl(current.toString(), {
        method: "HEAD",
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        return true;
      }
      if (![403, 404, 410].includes(response.status)) {
        throw new Error(
          "Conflict error. The old receipt URL could not be verified",
        );
      }
    }
    return false;
  }

  async importPath(props: {
    filePath: string;
    slug: string;
    validate?: (bytes: Uint8Array) => void;
  }) {
    const bytes = await fs.readFile(props.filePath);
    props.validate?.(bytes);
    const name = path.basename(props.filePath);
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(bytes);
    let dimensions = { width: 0, height: 0 };
    try {
      const { imageSize } = await import("image-size");
      const size = imageSize(bytes);
      dimensions = { width: size.width || 0, height: size.height || 0 };
    } catch {
      /* Text and non-image files have no dimensions. */
    }
    const provider = new Provider({
      type: FILE_STORAGE_PROVIDER,
      folder: FILE_STORAGE_FOLDER,
    });
    const file = Object.assign(bytes, {
      name,
      arrayBuffer: async () => Uint8Array.from(bytes).buffer,
    });
    const location = await provider.uploadFile({ file });
    return this.create({
      data: {
        file: location,
        slug: props.slug,
        adminTitle: name,
        alt: name,
        size: bytes.length,
        extension: detected?.ext || path.extname(name).slice(1),
        mimeType: detected?.mime || "text/plain",
        ...dimensions,
      },
    });
  }

  async storePublicImage(file: File, options?: { requestId: string }) {
    if (!file.size || file.size > FILE_STORAGE_MAX_UPLOAD_BYTES) {
      throw new Error(
        "Validation error. Image exceeds the file upload limit or is empty",
      );
    }
    const bytes = await file.arrayBuffer();
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
    const formats = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      "image/avif",
    ];
    if (!detected || !formats.includes(detected.mime)) {
      throw new Error(
        "Validation error. Upload a PNG, JPEG, WebP, GIF or AVIF image",
      );
    }
    const { imageSize } = await import("image-size");
    let dimensions: ReturnType<typeof imageSize>;
    try {
      dimensions = imageSize(new Uint8Array(bytes));
    } catch {
      throw new Error("Validation error. Image dimensions could not be read");
    }
    const filename = randomUUID();
    const name =
      file.name
        .replace(/[\x00-\x1f\x7f/\\]/g, "_")
        .trim()
        .slice(0, 180) || `image.${detected.ext}`;
    if (options) {
      const upload = new File([bytes], `image.${detected.ext}`, {
        type: detected.mime,
      });
      const entity = await this.createUpload({
        upload: { name: "file", file: upload },
        metadata: { adminTitle: name, alt: name },
        requestId: options.requestId,
      });
      return { entity, discard: async () => {} };
    }
    const storage = new Provider({
      type: FILE_STORAGE_PROVIDER,
      folder: FILE_STORAGE_FOLDER,
    });
    const upload = new File([bytes], `${filename}.${detected.ext}`, {
      type: detected.mime,
    });
    const location = await storage.uploadFile({
      file: upload,
      options: { fileName: filename },
    });
    const object = this.publicUpload.storedObject(location);
    if (object?.name !== `${filename}.${detected.ext}`) {
      throw new Error(
        "Conflict error. The stored object does not match the reserved path",
      );
    }
    const discard = async () => {
      if (!(await this.repository.referencesPublicObject(object.name))) {
        await storage.deleteFile(object);
      }
    };
    try {
      const entity = await this.create({
        data: {
          file: location,
          adminTitle: name,
          alt: name,
          size: file.size,
          extension: detected.ext,
          mimeType: detected.mime,
          width: dimensions.width,
          height: dimensions.height,
        },
      });
      return { entity, discard };
    } catch (error) {
      await discard().catch((cleanupError) => {
        logger.error(
          "Failed to discard a public image after its File record could not be created",
          cleanupError,
        );
      });
      throw error;
    }
  }

  async storePublicationMedia(
    file: File,
    slug: string,
    kind: "image" | "video" | "download",
  ) {
    const rollback = consistencyContext.getStore()?.rollbackEffects;
    if (!rollback) {
      throw new Error(
        "Internal error. Publication media require a transaction",
      );
    }
    const limit =
      kind === "video"
        ? publicationVideoMaxBytes
        : publicationImageFileLimits.maxFileBytes;
    if (!file.size || file.size > limit) {
      throw new Error(
        "Validation error. Publication file size is out of range",
      );
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const id = randomUUID();
    const media = await this.publicationUpload(id, file.name, bytes, kind);
    const { source, data, ...metadata } = media;
    const filename = await this.publicationMediaFilename(source);
    await fs.mkdir(path.dirname(filename), { recursive: true });
    await fs.writeFile(filename, data, { flag: "wx" });
    rollback.push(() => fs.rm(filename, { force: true }));
    return this.repository.insertPublicationMedia({
      id,
      file: source.slice("/public".length),
      slug,
      size: data.length,
      ...metadata,
    });
  }

  private async publicationUpload(
    id: string,
    name: string,
    bytes: Buffer,
    kind: "image" | "video" | "download",
  ) {
    if (kind === "download") {
      if (
        !name.trim() ||
        name.length > 180 ||
        /[\x00-\x1f\x7f/\\]/.test(name)
      ) {
        throw new Error("Validation error. Invalid download name");
      }
      return {
        data: bytes,
        source: publicPublicationDownloadPath(id),
        variant: "publication-inline-download",
        adminTitle: name.trim(),
        extension: "bin",
        mimeType: "application/octet-stream",
      };
    }
    const { fileTypeFromBuffer } = await import("file-type");
    const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
    if (kind === "video") {
      return this.publicationVideo(id, bytes, detected?.mime);
    }
    return this.publicationImage(id, bytes, detected?.mime);
  }

  private publicationVideo(id: string, data: Buffer, mimeType?: string) {
    if (mimeType !== "video/mp4" && mimeType !== "video/webm") {
      throw new Error("Validation error. Upload an MP4 or WebM video");
    }
    const extension = mimeType === "video/mp4" ? "mp4" : "webm";
    return {
      data,
      source: publicPublicationVideoPath(id, extension),
      variant: "publication-inline-video",
      adminTitle: "Publication video",
      extension,
      mimeType,
    };
  }

  private async publicationImage(id: string, bytes: Buffer, mimeType?: string) {
    if (!mimeType || !publicationPhotoMimeTypes.includes(mimeType)) {
      throw new Error(
        "Validation error. Upload a PNG, JPEG, WebP or AVIF image",
      );
    }
    const limits = publicationImageFileLimits;
    const { default: sharp } = await import("sharp");
    const image = sharp(bytes, {
      limitInputPixels: limits.maxPixels,
      failOn: "warning",
    });
    const encoded = await (async () => {
      try {
        const { pages, width, height } = await image.metadata();
        if (
          (pages ?? 1) !== 1 ||
          !width ||
          !height ||
          width > limits.maxDimension ||
          height > limits.maxDimension
        ) {
          throw new Error("Invalid image dimensions or frames");
        }
        return await image
          .rotate()
          .webp()
          .toBuffer({ resolveWithObject: true });
      } catch {
        throw new Error(
          "Validation error. Publication image could not be decoded within the size limits",
        );
      }
    })();
    if (encoded.data.length > limits.maxFileBytes) {
      throw new Error(
        "Validation error. Publication image size is out of range",
      );
    }
    return {
      data: encoded.data,
      source: publicPublicationImagePath(id),
      variant: "publication-inline-image",
      adminTitle: "Publication photo",
      extension: "webp",
      mimeType: "image/webp",
      width: encoded.info.width,
      height: encoded.info.height,
    };
  }

  private async publicationMediaFilename(source: string) {
    let directory = path.resolve("public");
    try {
      directory = await fs.realpath("apps/api/public");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
    return path.join(directory, source.slice("/public/".length));
  }

  override async restore(
    props: Parameters<Repository["restore"]>[0],
  ): Promise<typeof Table.$inferSelect> {
    return this.withFileLock(props.id, () => super.restore(props));
  }

  override async destroy(props: Parameters<Repository["destroy"]>[0]) {
    return this.repository.withFileLock(props.id, async (file) => {
      if (!file?.deletedAt) throw new Error("Not Found error. File not found");
      const result = await super.destroy(props);
      if (!file.privateDigest && this.publicUpload.storedObject(file.file)) {
        await this.publicUpload.scheduleCleanup(file.file);
      } else {
        await new StoredFiles(this, this.publicUpload).removeLocal(file);
      }
      return result;
    });
  }

  async getUniqueFileName({
    extension,
  }: {
    extension: string;
  }): Promise<string> {
    const fileName = crypto.getRandomValues(new Uint32Array(1))[0].toString(16);

    const root = process.cwd();
    const filePath = path.join(root, "public", fileName + "." + extension);

    try {
      await fs.access(filePath);
      return await this.getUniqueFileName({ extension });
    } catch {
      return fileName;
    }
  }
}
