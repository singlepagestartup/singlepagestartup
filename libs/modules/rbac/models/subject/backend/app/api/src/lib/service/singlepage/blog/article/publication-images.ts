import {
  publicPublicationImagePath,
  publicationDraftImageId,
  route as fileRoute,
  publicPublicationImageId,
  publicPublicationVideoId,
  publicPublicationDownloadId,
  type IModel as IFile,
} from "@sps/file-storage/models/file/sdk/model";

import { createHash } from "node:crypto";
import {
  route as filePlacementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";

import {
  publicationInlineImageLimits,
  publicationUploadWithinLimits,
  type IPublicationInlineImageInput,
  type TPublicationMediaKind,
  type IArticleContentInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

interface ISliderBlock {
  type: "slider";
  attrs: { id?: string | null; photos?: string[]; orderIndex?: number };
}

type TDescription = IArticleContentInput["description"];

function unavailable(): never {
  throw new Error("Conflict error. Publication carousel is unavailable");
}

const mediaKinds = {
  image: {
    file: "publication-inline-image",
    placement: "inline-image",
    readId: publicPublicationImageId,
  },
  video: {
    file: "publication-inline-video",
    placement: "inline-video",
    readId: publicPublicationVideoId,
  },
  download: {
    file: "publication-inline-download",
    placement: "inline-download",
    readId: publicPublicationDownloadId,
  },
};

interface IStoredMedia {
  placement: IPlacement;
  file: IFile;
  draftId: string;
  kind: TPublicationMediaKind;
}

function slugPrefix(articleId: string, kind: TPublicationMediaKind) {
  return `publication-${kind}-${articleId}-`;
}

function uploadFiles(uploads: IPublicationInlineImageInput[]) {
  const files = new Map<string, IPublicationInlineImageInput>();
  if (uploads.length > publicationInlineImageLimits.maxCount) {
    throw new Error("Validation error. Too many publication media files");
  }
  for (const upload of uploads) {
    const { id, file, kind } = upload;
    if (!publicationDraftImageId(`draft:${id}`) || files.has(id)) {
      throw new Error(
        "Validation error. Invalid or duplicate publication file id",
      );
    }
    const limit =
      kind === "video"
        ? publicationInlineImageLimits.maxVideoBytes
        : publicationInlineImageLimits.maxFileBytes;
    if (!file.size || file.size > limit) {
      throw new Error(
        "Validation error. Publication file size is out of range",
      );
    }
    files.set(id, upload);
  }
  if (!publicationUploadWithinLimits(uploads)) {
    throw new Error(
      "Validation error. Publication files exceed the combined upload limit",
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

  private async coverPlacement(articleId: string) {
    const [placement] = await this.placements.find({
      params: {
        filters: {
          and: [
            { column: "articleId", method: "eq", value: articleId },
            { column: "variant", method: "eq", value: "default" },
          ],
        },
        orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
        limit: 1,
      },
    });
    return placement;
  }

  async cover(articleId: string) {
    const placement = await this.coverPlacement(articleId);
    if (!placement) return;
    const file = await this.files.findById({
      id: placement.fileStorageModuleFileId,
    });
    if (
      file?.file?.startsWith("/file-storage/") &&
      file.mimeType?.startsWith("image/") &&
      !file.privateDigest
    ) {
      return "/public" + file.file;
    }
    return undefined;
  }

  private async stored(articleId: string): Promise<IStoredMedia[]> {
    const placements = await this.placements.find({
      params: {
        filters: {
          and: [
            { column: "articleId", method: "eq", value: articleId },
            {
              column: "variant",
              method: "inArray",
              value: Object.values(mediaKinds).map((media) => media.placement),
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
              method: "inArray",
              value: Object.values(mediaKinds).map((media) => media.file),
            },
          ],
        },
      },
    });
    const byId = new Map(files.map((file) => [file.id, file]));
    const owned: IStoredMedia[] = [];
    for (const placement of placements) {
      const file = byId.get(placement.fileStorageModuleFileId);
      if (!file) {
        continue;
      }
      const kind = (
        Object.keys(mediaKinds) as (keyof typeof mediaKinds)[]
      ).find((key) => mediaKinds[key].placement === placement.variant);
      if (
        !kind ||
        file.variant !== mediaKinds[kind].file ||
        mediaKinds[kind].readId("/public" + file.file) !== file.id
      ) {
        continue;
      }
      // The placement identifies the current article. The slug retains the source UUID after seed.
      const match =
        /^publication-(image|video|download)-([a-f0-9-]{36})-([a-f0-9-]{36})-([a-f0-9]{64})$/i.exec(
          file.slug,
        );
      if (
        !match ||
        match[1] !== kind ||
        !publicationDraftImageId("draft:" + match[2])
      ) {
        continue;
      }
      const draftId = publicationDraftImageId("draft:" + match[3]);
      if (draftId) {
        owned.push({ placement, file, draftId, kind });
      }
    }
    return owned;
  }

  private get widgetPlacements() {
    return this.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  }

  // Only article-local positions travel in the body. The editor uses the current installation's IDs.
  private mapSlides(
    description: TDescription,
    visit: (block: ISliderBlock, language: "en" | "ru", index: number) => void,
  ) {
    const result = { ...description };
    for (const language of ["en", "ru"] as const) {
      let index = 0;
      const text = description[language];
      if (!text?.includes('"slider"')) {
        continue;
      }
      const document: { content?: ISliderBlock[] } = JSON.parse(text);
      for (const block of document.content ?? []) {
        if (block.type === "slider") {
          visit(block, language, index);
          index++;
        }
      }
      result[language] = JSON.stringify(document);
    }
    return result;
  }

  async forEditor(articleId: string, description: TDescription) {
    if (
      !Object.values(description).some((text) => text?.includes('"slider"'))
    ) {
      return description;
    }
    const placements =
      await this.widgetPlacements.publicationSliders(articleId);
    const media = await this.stored(articleId);
    const owned = new Set(
      media.filter((item) => item.kind === "image").map((item) => item.file.id),
    );
    return this.mapSlides(description, (block) => {
      const { orderIndex } = block.attrs;
      if (orderIndex === undefined) {
        return unavailable();
      }
      const placement = placements.get(orderIndex);
      if (!placement || placement.fileIds.some((id) => !owned.has(id))) {
        return unavailable();
      }
      block.attrs = {
        id: placement.id,
        photos: placement.fileIds.map(publicPublicationImagePath),
      };
    });
  }

  async setCover(
    articleId: string,
    uploadId: string | null,
    uploads: IPublicationInlineImageInput[],
  ) {
    const files = uploadFiles(uploads);
    const upload = uploadId && files.get(uploadId);
    if (
      files.size !== (uploadId ? 1 : 0) ||
      (uploadId && (!upload || (upload.kind ?? "image") !== "image"))
    )
      throw new Error("Validation error. Expected a single cover image");
    const previous = await this.coverPlacement(articleId);
    if (!upload) {
      if (previous) await this.placements.delete({ id: previous.id });
      return;
    }
    const digest = createHash("sha256")
      .update(new Uint8Array(await upload.file.arrayBuffer()))
      .digest("hex");
    const slug = slugPrefix(articleId, "image") + upload.id + "-" + digest;
    if (previous) {
      const file = await this.files.findById({
        id: previous.fileStorageModuleFileId,
      });
      if (file?.slug === slug) return;
    }
    const file = await this.files.storePublicationMedia(
      upload.file,
      slug,
      "image",
    );
    if (previous) await this.placements.delete({ id: previous.id });
    const placement = await this.placements.create({
      data: { articleId, fileStorageModuleFileId: file.id, variant: "default" },
    });
    await this.subject.protectedContent.issueRecordPermissions([
      fileRoute + "/" + file.id,
      filePlacementRoute + "/" + placement.id,
    ]);
  }
}
