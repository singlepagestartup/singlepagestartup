import { publicationContentPath } from "@sps/file-storage/models/file/sdk/model";
import {
  publicationInlineImageLimits,
  type IPublicationInlineImageInput,
  type IPublicationCoverInput,
} from "@sps/rbac/models/subject/sdk/model";
import { articleUnavailable } from "./utils";
import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(
    scope: IArticleScope,
    input: IPublicationCoverInput,
    inlineImages: IPublicationInlineImageInput[],
  ) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      const images = this.publications.publicationImages;
      if ("fileStorageModuleFileId" in input) {
        if (inlineImages.length)
          throw new Error("Validation error. Choose one cover source");
        const id = input.fileStorageModuleFileId;
        // Only this article's public widget streams may become permanent public copies.
        const { reads } = await this.publications.audience.current(
          scope,
          article,
        );
        if (reads.get(publicationContentPath(id))?.length !== 0)
          return articleUnavailable();
        const source =
          await this.publications.subject.modules.fileStorage.file.privateContent.findById(
            {
              id,
              variant: "publication-protected",
              maxBytes: publicationInlineImageLimits.maxFileBytes,
            },
          );
        if (!source?.mimeType.startsWith("image/"))
          throw new Error(
            "Validation error. Choose a public article image within the cover size limit",
          );
        const file = new File(
          [new Uint8Array(source.bytes)],
          source.name || "cover",
          { type: source.mimeType },
        );
        await images.setCover(article.id, id, [{ id, file }]);
      } else {
        await images.setCover(article.id, input.coverUploadId, inlineImages);
      }
      return this.publications.detail(scope, article);
    });
  }
}
