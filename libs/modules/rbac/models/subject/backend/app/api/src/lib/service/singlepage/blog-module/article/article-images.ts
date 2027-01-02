import {
  publicEditorImagePath,
  editorDraftImageId,
  route as fileRoute,
  publicEditorImageId,
  publicEditorVideoId,
  publicEditorDownloadId,
  type IModel as IFile,
} from "@sps/file-storage/models/file/sdk/model";

import { createHash } from "node:crypto";
import {
  route as filePlacementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";

import {
  articleInlineImageLimits,
  editorUploadWithinLimits,
  type IArticleInlineImageInput,
  type TArticleMediaKind,
  type IArticleContentInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

interface ISliderBlock {
  type: "slider";
  attrs: { id?: string | null; photos?: string[]; orderIndex?: number };
}

type TDescription = IArticleContentInput["description"];

function unavailable(): never {
  throw new Error("Conflict error. Article carousel is unavailable");
}

const mediaKinds = {
  image: {
    file: "publication-inline-image",
    placement: "inline-image",
    readId: publicEditorImageId,
  },
  video: {
    file: "publication-inline-video",
    placement: "inline-video",
    readId: publicEditorVideoId,
  },
  download: {
    file: "publication-inline-download",
    placement: "inline-download",
    readId: publicEditorDownloadId,
  },
};

interface IStoredMedia {
  placement: IPlacement;
  file: IFile;
  draftId: string;
  kind: TArticleMediaKind;
}

function slugPrefix(articleId: string, kind: TArticleMediaKind) {
  return `publication-${kind}-${articleId}-`;
}

function uploadFiles(uploads: IArticleInlineImageInput[]) {
  const files = new Map<string, IArticleInlineImageInput>();
  if (uploads.length > articleInlineImageLimits.maxCount) {
    throw new Error("Validation error. Too many article media files");
  }
  for (const upload of uploads) {
    const { id, file, kind } = upload;
    if (!editorDraftImageId(`draft:${id}`) || files.has(id)) {
      throw new Error("Validation error. Invalid or duplicate article file id");
    }
    const limit =
      kind === "video"
        ? articleInlineImageLimits.maxVideoBytes
        : articleInlineImageLimits.maxFileBytes;
    if (!file.size || file.size > limit) {
      throw new Error("Validation error. Article file size is out of range");
    }
    files.set(id, upload);
  }
  if (!editorUploadWithinLimits(uploads)) {
    throw new Error(
      "Validation error. Article files exceed the combined upload limit",
    );
  }
  return files;
}

export class ArticleImages {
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
        !editorDraftImageId("draft:" + match[2])
      ) {
        continue;
      }
      const draftId = editorDraftImageId("draft:" + match[3]);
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
    const placements = await this.widgetPlacements.widgetSliders(articleId);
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
        photos: placement.fileIds.map(publicEditorImagePath),
      };
    });
  }

  async setCover(
    articleId: string,
    uploadId: string | null,
    uploads: IArticleInlineImageInput[],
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
    const file = await this.files.storeEditorMedia(upload.file, slug, "image");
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
