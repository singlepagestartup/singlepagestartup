import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { route as sliderRoute } from "@sps/website-builder/models/slider/sdk/model";
import { route as slideRoute } from "@sps/website-builder/models/slide/sdk/model";
import { route as widgetSliderRoute } from "@sps/website-builder/relations/widgets-to-sliders/sdk/model";
import { route as sliderSlideRoute } from "@sps/website-builder/relations/sliders-to-slides/sdk/model";
import { route as slideFileRoute } from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/model";
import { route as placementRoute } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  publicPublicationImagePath,
  publicationDraftImageId,
} from "@sps/shared-utils";
import { createHash } from "node:crypto";
import {
  route as filePlacementRoute,
  publicationInlineImagePlacementVariant,
  publicationInlineVideoPlacementVariant,
  publicationInlineDownloadPlacementVariant,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  route as fileRoute,
  publicPublicationImageId,
  publicPublicationVideoId,
  publicPublicationDownloadId,
  publicPublicationVideoVariant,
  publicPublicationDownloadVariant,
  publicPublicationImageVariant,
  type IModel as IFile,
} from "@sps/file-storage/models/file/sdk/model";
import {
  publicationInlineImageLimits,
  publicationInlineMediaSources,
  publicationUploadWithinLimits,
  resolvePublicationInlineImageSources,
  type IPublicationInlineImageInput,
  type TPublicationMediaKind,
  type IPublicationUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

interface ISliderBlock {
  type: "slider";
  attrs: { id?: string | null; photos?: string[]; orderIndex?: number };
}

type TDescription = IPublicationUpdateInput["description"];

function unavailable(): never {
  throw new Error("Conflict error. Publication carousel is unavailable");
}

const mediaKinds = {
  image: {
    file: publicPublicationImageVariant,
    placement: publicationInlineImagePlacementVariant,
    readId: publicPublicationImageId,
  },
  video: {
    file: publicPublicationVideoVariant,
    placement: publicationInlineVideoPlacementVariant,
    readId: publicPublicationVideoId,
  },
  download: {
    file: publicPublicationDownloadVariant,
    placement: publicationInlineDownloadPlacementVariant,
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

  private async saveSliders(
    articleId: string,
    description: TDescription,
    mode: "create" | "update" | "replay",
    previous?: TDescription,
  ) {
    const blocks: { id?: string | null; fileIds: string[] }[] = [];
    // A translated reference to the same carousel uses the same placement.
    const shared = new Map<string, number>();
    const result = this.mapSlides(description, (block, language, index) => {
      const { id, photos } = block.attrs;
      const fileIds = photos?.map(
        (src) => publicPublicationImageId(src) ?? unavailable(),
      );
      if (
        !fileIds?.length ||
        new Set(fileIds).size !== fileIds.length ||
        (mode !== "update" && id)
      ) {
        return unavailable();
      }
      const key = JSON.stringify([index, id, fileIds]);
      const sharedIndex = shared.get(key);
      if (sharedIndex !== undefined) {
        block.attrs = { orderIndex: sharedIndex };
        return;
      }
      const orderIndex = blocks.length;
      if (language === "en") shared.set(key, orderIndex);
      blocks.push({ id, fileIds });
      block.attrs = { orderIndex };
    });
    if (
      !blocks.length &&
      !Object.values(previous ?? {}).some((text) => text?.includes('"slider"'))
    ) {
      return result;
    }
    if (mode === "replay") {
      const saved = await this.widgetPlacements.publicationSliders(articleId);
      if (saved.size !== blocks.length) {
        return unavailable();
      }
      for (const [index, { fileIds }] of blocks.entries()) {
        const ids = saved.get(index)?.fileIds;
        if (
          !ids ||
          ids.length !== fileIds.length ||
          ids.some((id, i) => id !== fileIds[i])
        ) {
          return unavailable();
        }
      }
    } else {
      const { sliders, slides } =
        await this.widgetPlacements.replacePublicationSliders(
          articleId,
          blocks,
        );
      await this.subject.protectedContent.issueRecordPermissions(
        [
          ...sliders.flatMap(({ widgetId, sliderId, linkId, placementId }) => [
            placementRoute + "/" + placementId,
            widgetRoute + "/" + widgetId,
            widgetSliderRoute + "/" + linkId,
            sliderRoute + "/" + sliderId,
          ]),
          ...slides.flatMap(({ slideId, linkId, fileLinkId }) => [
            slideRoute + "/" + slideId,
            sliderSlideRoute + "/" + linkId,
            slideFileRoute + "/" + fileLinkId,
          ]),
        ],
        [],
      );
    }
    return result;
  }

  async resolve(
    articleId: string,
    input: IPublicationUpdateInput,
    uploads: IPublicationInlineImageInput[],
    mode: "create" | "replay" | "update",
    previous?: TDescription,
  ) {
    const sources = publicationInlineMediaSources(input.description);
    const coverSrc = input.coverUploadId
      ? "draft:" + input.coverUploadId
      : undefined;
    if (coverSrc) {
      if (sources.has(coverSrc))
        throw new Error("Validation error. Upload the cover separately");
      sources.set(coverSrc, "image");
    }
    const previousCover =
      mode !== "create" &&
      (input.coverUploadId !== undefined || mode === "replay")
        ? await this.coverPlacement(articleId)
        : undefined;
    if (mode === "replay" && Boolean(previousCover) !== Boolean(coverSrc)) {
      throw new Error("Conflict error. Article cover changed");
    }
    let coverFileId: string | undefined;
    if (sources.size > publicationInlineImageLimits.maxCount) {
      throw new Error("Validation error. Too many publication media files");
    }
    const files = uploadFiles(uploads);
    for (const id of files.keys()) {
      if (!sources.has(`draft:${id}`)) {
        throw new Error(
          "Validation error. Publication file is absent from the article body",
        );
      }
    }
    let existing: IStoredMedia[] = [];
    if (mode !== "create") {
      existing = await this.stored(articleId);
    }
    const byFileId = new Map(existing.map((media) => [media.file.id, media]));
    const byDraftId = new Map(existing.map((media) => [media.draftId, media]));
    const used = new Set<string>();
    const changes = new Map<string, string>();
    const added: IFile[] = [];
    for (const [src, kind] of sources) {
      const draftId = publicationDraftImageId(src);
      if (!draftId) {
        const fileId = mediaKinds[kind].readId(src);
        if (!fileId || byFileId.get(fileId)?.kind !== kind) {
          throw new Error(
            `Not Found error. This publication ${kind === "video" ? "video" : "photo"} is unavailable`,
          );
        }
        used.add(fileId);
        continue;
      }
      const upload = files.get(draftId);
      if (!upload || (upload.kind ?? "image") !== kind) {
        throw new Error(
          "Validation error. Missing or mismatched publication file",
        );
      }
      const digest = createHash("sha256")
        .update(new Uint8Array(await upload.file.arrayBuffer()))
        .digest("hex");
      const slug = `${slugPrefix(articleId, kind)}${draftId}-${digest}`;
      if (src === coverSrc && previousCover) {
        const previousFile = await this.files.findById({
          id: previousCover.fileStorageModuleFileId,
        });
        if (
          previousFile?.variant === publicPublicationImageVariant &&
          previousFile.slug.endsWith("-" + draftId + "-" + digest)
        ) {
          coverFileId = previousFile.id;
          continue;
        }
      }
      const storedDraft = byDraftId.get(draftId);
      if (storedDraft) {
        if (
          src === coverSrc ||
          storedDraft.kind !== kind ||
          !storedDraft.file.slug.endsWith("-" + draftId + "-" + digest)
        ) {
          throw new Error(
            "Conflict error. Publication file upload cannot be replayed",
          );
        }
        used.add(storedDraft.file.id);
        changes.set(src, `/public${storedDraft.file.file}`);
        continue;
      }
      if (mode === "replay") {
        throw new Error(
          "Conflict error. Article creation request cannot be replayed",
        );
      }
      const file = await this.files.storePublicationMedia(
        upload.file,
        slug,
        kind,
      );
      if (src === coverSrc) coverFileId = file.id;
      added.push(file);
      changes.set(src, `/public${file.file}`);
    }
    const resolved = resolvePublicationInlineImageSources(
      input.description,
      changes,
    );
    const description = await this.saveSliders(
      articleId,
      resolved,
      mode,
      previous,
    );
    return {
      description,
      added,
      coverFileId,
      replacedCover:
        previousCover && previousCover.fileStorageModuleFileId !== coverFileId
          ? previousCover
          : undefined,
      removed: existing.filter(({ file }) => !used.has(file.id)),
    };
  }

  async remove(articleId: string) {
    const removed = await this.stored(articleId);
    await this.apply(articleId, { added: [], removed });
  }

  async apply(
    articleId: string,
    {
      added,
      removed,
      coverFileId,
      replacedCover,
    }: {
      added: IFile[];
      removed: IStoredMedia[];
      coverFileId?: string;
      replacedCover?: IPlacement;
    },
  ) {
    if (replacedCover) await this.placements.delete({ id: replacedCover.id });
    for (const file of added) {
      const media = Object.values(mediaKinds).find(
        (entry) => entry.file === file.variant,
      );
      if (!media) {
        throw new Error("Validation error. Unknown publication file");
      }
      const placement = await this.placements.create({
        data: {
          articleId,
          fileStorageModuleFileId: file.id,
          variant: file.id === coverFileId ? "default" : media.placement,
        },
      });
      await this.subject.protectedContent.issueRecordPermissions(
        [fileRoute + "/" + file.id, filePlacementRoute + "/" + placement.id],
        [],
      );
    }
    for (const { file, placement } of removed) {
      await this.files.lock([file.id], "update");
      // Editing the article removes the placement. The File has its own lifecycle.
      await this.placements.delete({ id: placement.id });
    }
  }
}
