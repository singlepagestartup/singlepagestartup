import { publicationDraftImageId } from "@sps/shared-utils";
import { createHash } from "node:crypto";
import {
  publicationInlineImagePlacementVariant,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  publicPublicationImageId,
  publicPublicationImagePath,
  publicPublicationImageVariant,
  type IModel as IFile,
} from "@sps/file-storage/models/file/sdk/model";
import {
  publicationInlineImageLimits,
  publicationInlineImageSources,
  resolvePublicationInlineImageSources,
  type IPublicationInlineImageInput,
  type IPublicationUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

interface IStoredPhoto {
  placement: IPlacement;
  file: IFile;
  draftId: string;
}

function slugPrefix(articleId: string) {
  return `publication-image-${articleId}-`;
}

function uploadFiles(uploads: IPublicationInlineImageInput[]) {
  const files = new Map<string, File>();
  let total = 0;
  if (uploads.length > publicationInlineImageLimits.maxCount) {
    throw new Error("Validation error. Too many publication photos");
  }
  for (const { id, file } of uploads) {
    if (!publicationDraftImageId(`draft:${id}`) || files.has(id)) {
      throw new Error(
        "Validation error. Invalid or duplicate publication photo id",
      );
    }
    if (!file.size || file.size > publicationInlineImageLimits.maxFileBytes) {
      throw new Error(
        "Validation error. Publication image size is out of range",
      );
    }
    total += file.size;
    files.set(id, file);
  }
  if (total > publicationInlineImageLimits.maxTotalBytes) {
    throw new Error(
      "Validation error. Publication photos exceed the combined upload limit",
    );
  }
  return files;
}

export class PublicationImages {
  constructor(private readonly subject: Subject) {}

  private get files() {
    return this.subject.modules.fileStorage.file;
  }

  private get placements() {
    return this.subject.modules.blog.articlesToFileStorageModuleFiles;
  }

  private async stored(articleId: string): Promise<IStoredPhoto[]> {
    const placements = await this.placements.find({
      params: {
        filters: {
          and: [
            { column: "articleId", method: "eq", value: articleId },
            {
              column: "variant",
              method: "eq",
              value: publicationInlineImagePlacementVariant,
            },
          ],
        },
      },
    });
    if (!placements.length) {
      return [];
    }
    const files = await this.files.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: placements.map(
                ({ fileStorageModuleFileId }) => fileStorageModuleFileId,
              ),
            },
            {
              column: "variant",
              method: "eq",
              value: publicPublicationImageVariant,
            },
          ],
        },
      },
    });
    const byId = new Map(files.map((file) => [file.id, file]));
    const prefix = slugPrefix(articleId);
    const owned: IStoredPhoto[] = [];
    for (const placement of placements) {
      const file = byId.get(placement.fileStorageModuleFileId);
      if (
        !file ||
        file.file !==
          publicPublicationImagePath(file.id).slice("/public".length) ||
        !file.slug.startsWith(prefix)
      ) {
        continue;
      }
      const draftId = publicationDraftImageId(
        `draft:${file.slug.slice(prefix.length, prefix.length + 36)}`,
      );
      if (draftId) {
        owned.push({ placement, file, draftId });
      }
    }
    return owned;
  }

  async resolve(
    articleId: string,
    input: IPublicationUpdateInput,
    uploads: IPublicationInlineImageInput[],
    mode: "create" | "replay" | "update",
  ) {
    const sources = publicationInlineImageSources(input.description);
    if (sources.length > publicationInlineImageLimits.maxCount) {
      throw new Error("Validation error. Too many publication photos");
    }
    const files = uploadFiles(uploads);
    const activeUploads = new Set(sources.map(publicationDraftImageId));
    for (const id of files.keys()) {
      if (!activeUploads.has(id)) {
        throw new Error(
          "Validation error. Publication photo is absent from the article body",
        );
      }
    }
    const existing = mode === "create" ? [] : await this.stored(articleId);
    const byFileId = new Map(existing.map((photo) => [photo.file.id, photo]));
    const byDraftId = new Map(existing.map((photo) => [photo.draftId, photo]));
    const used = new Set<string>();
    const changes = new Map<string, string>();
    const added: string[] = [];
    for (const src of sources) {
      const draftId = publicationDraftImageId(src);
      if (!draftId) {
        const fileId = publicPublicationImageId(src);
        if (!fileId || !byFileId.has(fileId)) {
          throw new Error(
            "Not Found error. This publication photo is unavailable",
          );
        }
        used.add(fileId);
        continue;
      }
      const upload = files.get(draftId);
      if (!upload) {
        throw new Error("Validation error. Missing publication photo upload");
      }
      const digest = createHash("sha256")
        .update(new Uint8Array(await upload.arrayBuffer()))
        .digest("hex");
      const slug = `${slugPrefix(articleId)}${draftId}-${digest}`;
      const previous = byDraftId.get(draftId);
      if (previous) {
        if (previous.file.slug !== slug) {
          throw new Error(
            "Conflict error. Publication photo upload cannot be replayed",
          );
        }
        used.add(previous.file.id);
        changes.set(src, publicPublicationImagePath(previous.file.id));
        continue;
      }
      if (mode === "replay") {
        throw new Error(
          "Conflict error. Article creation request cannot be replayed",
        );
      }
      const photo = await this.files.storePublicationImage(upload, slug);
      added.push(photo.id);
      changes.set(src, publicPublicationImagePath(photo.id));
    }
    return {
      description: resolvePublicationInlineImageSources(
        input.description,
        changes,
      ),
      added,
      removed: existing.filter(({ file }) => !used.has(file.id)),
    };
  }

  async remove(articleId: string) {
    const removed = await this.stored(articleId);
    await this.apply(articleId, { added: [], removed });
  }

  async apply(
    articleId: string,
    { added, removed }: { added: string[]; removed: IStoredPhoto[] },
  ) {
    for (const fileStorageModuleFileId of added) {
      await this.placements.create({
        data: {
          articleId,
          fileStorageModuleFileId,
          variant: publicationInlineImagePlacementVariant,
        },
      });
    }
    for (const { file, placement } of removed) {
      await this.files.lock([file.id], "update");
      const associations = await this.placements.placementsForFiles([file.id]);
      await this.placements.delete({ id: placement.id });
      if (associations.length === 1 && associations[0].id === placement.id) {
        await this.files.removePublicationImage(file);
      }
    }
  }
}
