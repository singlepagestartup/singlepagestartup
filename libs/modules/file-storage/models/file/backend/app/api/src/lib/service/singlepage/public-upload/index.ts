import { createHash, randomUUID } from "node:crypto";
import { imageSize } from "image-size";
import { Provider, UploadRejected } from "@sps/providers-file-storage";
import { consistencyContext } from "@sps/shared-backend-api";
import {
  AWS_S3_BUCKET_NAME,
  FILE_STORAGE_FOLDER,
  FILE_STORAGE_MAX_UPLOAD_BYTES,
  FILE_STORAGE_PROVIDER,
} from "@sps/shared-utils";
import { logger } from "@sps/backend-utils";
import { z } from "zod";
import type { Service as FileService } from "..";

const channelSlug = "file-storage-object-cleanup";
const keyedUploadChannelSlug = "file-storage-keyed-uploads";
const uploadLeaseSeconds = 15 * 60;
const cleanupConcurrency = 32;
const cleanupHistoryMs = 7 * 24 * 60 * 60 * 1000;
const objectName = z.string().regex(/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,16}$/);
const cleanupPayload = z.object({
  name: objectName,
  storage: z.string(),
  expectedUrl: z.url().optional(),
  hash: z.string().optional(),
  fileId: z.uuid().optional(),
});

interface IUploadInput {
  upload: { name: string; file: File };
  metadata?: Record<string, unknown>;
  requestId?: string;
  recreateMissingRecord?: boolean;
}

function digest(value: string | Buffer) {
  return createHash("sha256").update(value).digest("hex");
}

export class PublicUpload {
  constructor(private readonly service: FileService) {}

  private provider() {
    return new Provider({
      type: FILE_STORAGE_PROVIDER,
      folder: FILE_STORAGE_FOLDER,
    });
  }

  private storageKey() {
    return JSON.stringify([
      FILE_STORAGE_PROVIDER,
      FILE_STORAGE_FOLDER,
      FILE_STORAGE_PROVIDER === "aws-s3" ? AWS_S3_BUCKET_NAME : null,
    ]);
  }

  storedObject(location: string | undefined | null) {
    if (!location) {
      return;
    }
    let url;
    try {
      url = new URL(location, "https://local.invalid");
    } catch {
      return;
    }
    const folder = FILE_STORAGE_FOLDER.replace(/^\/+|\/+$/g, "");
    const pathname = url.pathname.replace(
      FILE_STORAGE_PROVIDER === "local" ? /^\/(?:public\/)?/ : /^\//,
      "",
    );
    const prefix = `${folder}/`;
    if (!pathname.startsWith(prefix)) {
      return;
    }
    const name = objectName.safeParse(pathname.slice(prefix.length));
    if (!name.success) {
      return;
    }
    if (FILE_STORAGE_PROVIDER === "local") {
      if (
        url.hostname === "local.invalid" &&
        !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(location)
      ) {
        return { name: name.data };
      }
      return;
    }
    if (url.protocol !== "https:" || url.username || url.password) {
      return;
    }
    const hostname =
      FILE_STORAGE_PROVIDER === "aws-s3"
        ? url.hostname === `${AWS_S3_BUCKET_NAME}.s3.amazonaws.com`
        : url.hostname.endsWith(".blob.vercel-storage.com");
    if (hostname) {
      return { name: name.data, expectedUrl: url.origin + url.pathname };
    }
    return undefined;
  }

  private async findChannel(slug: string) {
    const { channel } = this.service.modules.broadcast;
    const [existing] = await channel.find({
      params: {
        filters: { and: [{ column: "slug", method: "eq", value: slug }] },
      },
    });
    return existing;
  }

  private async channel(slug: string) {
    const { channel } = this.service.modules.broadcast;
    return this.service.repository.withPublicObjectLock(slug, async () => {
      const existing = await this.findChannel(slug);
      if (existing) {
        return existing;
      }
      return channel.create({
        data: { slug, title: slug },
      });
    });
  }

  async scheduleCleanup(location: string | undefined | null) {
    const object = this.storedObject(location);
    if (!object) {
      return;
    }
    const commit = consistencyContext.getStore()?.commitEffects;
    if (!commit) {
      throw new Error("Internal error. Storage cleanup requires a transaction");
    }
    const channel = await this.channel(channelSlug);
    await this.service.modules.broadcast.channel.queue.publish({
      channelId: channel.id,
      key: `remove:${digest(JSON.stringify([this.storageKey(), object]))}`,
      payload: JSON.stringify({ ...object, storage: this.storageKey() }),
    });
    commit.push(async () => {
      void this.wake();
    });
  }

  private async wake() {
    try {
      await this.drain();
    } catch (error) {
      logger.error("Failed to process pending File Storage cleanup", error);
    }
  }

  async drain() {
    await this.drainChannel(channelSlug);
    await this.drainChannel(keyedUploadChannelSlug);
  }

  private async drainChannel(slug: string) {
    const { channel } = this.service.modules.broadcast;
    const existing = await this.findChannel(slug);
    if (!existing) {
      return;
    }
    const queue = channel.queue;
    const jobs = await queue.reserve({
      channelId: existing.id,
      leaseSeconds: 120,
      concurrency: cleanupConcurrency,
      orderByLastAttempt: true,
    });
    for (const job of jobs) {
      if (!(await queue.start(job))) {
        continue;
      }
      try {
        const payload = cleanupPayload.parse(JSON.parse(job.payload));
        if (payload.storage !== this.storageKey()) {
          continue;
        }
        await this.service.repository.withPublicObjectLock(
          payload.name,
          async () => {
            if (
              !(await this.service.repository.referencesPublicObject(
                payload.name,
              ))
            ) {
              await this.provider().deleteFile({
                name: payload.name,
                ...(payload.expectedUrl && {
                  expectedUrl: payload.expectedUrl,
                }),
              });
            }
          },
        );
        await queue.acknowledge(job, job.payload);
      } catch (error) {
        logger.error("Failed to remove a detached File Storage object", error);
        // The lease keeps a temporarily unavailable provider from spinning.
      }
    }
    if (slug === channelSlug) {
      await queue.removeCompleted(
        existing.id,
        new Date(Date.now() - cleanupHistoryMs),
        100,
      );
    }
  }

  async create(input: IUploadInput) {
    return this.write(input, (data) => this.service.create({ data }));
  }

  async replace(id: string, input: Omit<IUploadInput, "requestId">) {
    const previous = await this.service.findById({ id });
    if (!previous || (await this.service.isProtectedPublicReceipt(previous))) {
      throw new Error("Not Found error. File not found");
    }
    return this.write(input, (data) =>
      this.service.withFileLock(id, async () => {
        const current = await this.service.findById({ id });
        if (
          !current ||
          current.file !== previous.file ||
          (await this.service.isProtectedPublicReceipt(current))
        ) {
          throw new Error("Conflict error. File version has changed");
        }
        const updated = await this.service.update({ id, data });
        if (!updated) {
          throw new Error("Conflict error. File version has changed");
        }
        await this.scheduleCleanup(previous.file);
        return updated;
      }),
    );
  }

  private async write(
    input: IUploadInput,
    publish: (
      data: Record<string, unknown>,
    ) => ReturnType<FileService["create"]>,
  ) {
    if (input.upload.name !== "file") {
      throw new Error("Validation error. The upload must use the file field");
    }
    const { file } = input.upload;
    if (!file.size || file.size > FILE_STORAGE_MAX_UPLOAD_BYTES) {
      throw new Error("Validation error. File size is out of range");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const { fileTypeFromBuffer } = await import("file-type");
    let detected = await fileTypeFromBuffer(bytes);
    if (!detected && file.name.toLowerCase().endsWith(".svg")) {
      detected = { ext: "svg", mime: "image/svg+xml" };
    }
    const ext = file.name.split(".").at(-1);
    const extension =
      ext && /^[a-zA-Z0-9]{1,16}$/.test(ext) ? ext : detected?.ext || "bin";
    let dimensions = { width: 0, height: 0 };
    try {
      const size = imageSize(bytes);
      dimensions = { width: size.width, height: size.height };
    } catch {
      // Files other than images have no dimensions.
    }

    const requestKey = input.requestId ? digest(input.requestId) : randomUUID();
    const data = {
      ...input.metadata,
      size: file.size,
      extension: detected?.ext ?? "",
      mimeType: file.type.startsWith("audio/")
        ? file.type
        : (detected?.mime ?? ""),
      ...dimensions,
    };
    const key = `stage:${requestKey}`;
    const filename = randomUUID();
    const hash = digest(
      JSON.stringify(
        [input.upload.name, file.name, digest(bytes), data],
        (_key, value) => {
          if (value && typeof value === "object" && !Array.isArray(value)) {
            return Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((key) => [key, value[key]]),
            );
          }
          return value;
        },
      ),
    );
    const payload = {
      name: `${filename}.${extension}`,
      hash,
      storage: this.storageKey(),
    };
    const channel = await this.channel(
      input.requestId ? keyedUploadChannelSlug : channelSlug,
    );
    const queue = this.service.modules.broadcast.channel.queue;
    const now = new Date();
    let owner: Parameters<typeof queue.renew>[0] = {
      channelId: channel.id,
      key,
      receipt: randomUUID(),
    };
    const accepted = await queue.publish({
      channelId: channel.id,
      key,
      payload: JSON.stringify(payload),
      previous: {
        receipt: owner.receipt,
        claimedAt: now,
        startedAt: now,
        leaseUntil: new Date(now.getTime() + uploadLeaseSeconds * 1000),
        finishedAt: null,
      },
    });
    if (!accepted) {
      const [state] = await queue.states(channel.id, [key]);
      if (!state) {
        throw new Error("Conflict error. File upload state has changed");
      }
      const saved = cleanupPayload.parse(JSON.parse(state.payload));
      const existing = saved.fileId
        ? await this.service.findById({ id: saved.fileId })
        : undefined;
      const recreate =
        input.recreateMissingRecord &&
        saved.fileId &&
        (!existing || existing.slug !== input.metadata?.slug);
      if (input.recreateMissingRecord && existing && !recreate) {
        if (await this.service.isProtectedPublicReceipt(existing)) {
          throw new Error("Not Found error. File not found");
        }
        return existing;
      }
      if ((!recreate && saved.hash !== hash) || !input.requestId) {
        throw new Error(
          "Conflict error. Upload key belongs to a different file",
        );
      }
      if (saved.fileId && !recreate) {
        if (!existing) {
          throw new Error(
            "Not Found error. The file from this upload no longer exists",
          );
        }
        return existing;
      }
      const [retry] = await queue.reserve({
        channelId: channel.id,
        concurrency: cleanupConcurrency,
        leaseSeconds: uploadLeaseSeconds,
        schedule: {
          keys: [key],
          select: (states) =>
            // Another writer may have committed between states() and reserve().
            // Never replace a receipt that now identifies its saved file.
            states.flatMap((row) =>
              row.finishedAt &&
              row.receipt === state.receipt &&
              row.payload === state.payload
                ? [
                    {
                      key,
                      previous: row.receipt,
                      payload: () => JSON.stringify(payload),
                    },
                  ]
                : [],
            ),
        },
      });
      if (!retry || !(await queue.start(retry))) {
        throw new Error("Conflict error. File upload is still pending");
      }
      owner = retry;
    }

    let location;
    let started = false;
    try {
      const provider = this.provider();
      await provider.connect();
      started = true;
      location = await provider.uploadFile({
        file: new File([new Uint8Array(bytes)], payload.name, {
          type: file.type,
        }),
        options: { fileName: filename },
      });
    } catch (error) {
      // Keep uncertain writes reserved for cleanup. A rejected upload left no
      // object behind, so the same key can reserve a new path immediately.
      if (
        !started ||
        error instanceof UploadRejected ||
        (FILE_STORAGE_PROVIDER === "local" &&
          error instanceof Error &&
          "code" in error &&
          ["EACCES", "EPERM", "EROFS", "ENOTDIR"].includes(String(error.code)))
      ) {
        await queue.acknowledge(owner, JSON.stringify(payload));
        throw error;
      }
      if (
        error instanceof Error &&
        (error.name === "PreconditionFailed" ||
          ("code" in error && error.code === "EEXIST"))
      ) {
        await queue.acknowledge(owner, JSON.stringify(payload));
        throw new Error(
          "Conflict error. The reserved storage path is already occupied",
        );
      }
      throw error;
    }
    try {
      if (this.storedObject(location)?.name !== payload.name) {
        throw new Error(
          "Conflict error. The stored object does not match the reserved path",
        );
      }
      return await this.service.repository.withPublicObjectLock(
        payload.name,
        async () => {
          if (!(await queue.renew(owner, uploadLeaseSeconds))) {
            throw new Error("Conflict error. File upload attempt expired");
          }
          const entity = await publish({
            ...data,
            file: location,
          });
          if (!entity) {
            throw new Error(
              "Conflict error. File metadata could not be published",
            );
          }
          if (
            !(await queue.acknowledge(
              owner,
              JSON.stringify({ ...payload, fileId: entity.id }),
            ))
          ) {
            throw new Error("Conflict error. File upload attempt expired");
          }
          return entity;
        },
      );
    } catch (error) {
      await queue.release(owner).catch(() => undefined);
      void this.wake();
      throw error;
    }
  }
}
