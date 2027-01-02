import { fileContentPath } from "@sps/file-storage/models/file/sdk/model";
import {
  articleInlineImageLimits,
  type IArticleInlineImageInput,
  type IArticleCoverInput,
} from "@sps/rbac/models/subject/sdk/model";
import { articleUnavailable } from "./utils";
import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(
    scope: IArticleScope,
    input: IArticleCoverInput,
    inlineImages: IArticleInlineImageInput[],
  ) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const images = this.articles.articleImages;
      if ("fileStorageModuleFileId" in input) {
        if (inlineImages.length)
          throw new Error("Validation error. Choose one cover source");
        const id = input.fileStorageModuleFileId;
        // Only this article's public widget streams may become permanent public copies.
        const { reads } = await this.articles.readPermissions.current(
          scope,
          article,
        );
        if (reads.get(fileContentPath(id))?.length !== 0)
          return articleUnavailable();
        const source =
          await this.articles.subject.modules.fileStorage.file.privateContent.findById(
            {
              id,
              variant: "publication-protected",
              maxBytes: articleInlineImageLimits.maxFileBytes,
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
      return this.articles.detail(scope, article);
    });
  }
}
