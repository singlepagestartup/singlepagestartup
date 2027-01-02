import { createHash } from "node:crypto";
import { type IArticleFileInput } from "@sps/rbac/models/subject/sdk/model";

import type { Service as AuthorArticles, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  execute(scope: IArticleScope, input: IArticleFileInput) {
    return this.articles.withArticleLock(scope, async () => {
      const article = await this.articles.managedArticle(scope);
      const files = await this.articles.files(scope.subjectId, article.id);
      const slot = files.find(
        ({ placement }) => placement.orderIndex === input.orderIndex,
      );
      if (slot) {
        const digest = createHash("sha256")
          .update(new Uint8Array(await input.file.arrayBuffer()))
          .digest("hex");
        if (
          slot.file.adminTitle === input.file.name.trim() &&
          slot.file.privateDigest === digest &&
          (slot.placement.variant === "publication-private") ===
            (input.purpose === "material") &&
          (slot.placement.variant === "publication-private-download") ===
            (input.purpose === "download")
        ) {
          return this.articles.detail(scope, article);
        }
        throw new Error(
          "Conflict error. Article file position is already in use",
        );
      }
      const readPermissions = this.articles.readPermissions;
      const state = await readPermissions.current(scope, article);
      const file =
        await this.articles.subject.blogModuleArticlePrivateFiles.createAttachment(
          article.id,
          input.file,
          input.orderIndex,
          "publication-protected",
          input.purpose,
        );
      await this.articles.subject.module.subjectsToFileStorageModuleFiles.create(
        {
          data: {
            subjectId: scope.subjectId,
            fileStorageModuleFileId: file.id,
            variant: "publication-owner",
          },
        },
      );
      return readPermissions.apply(scope, article, state);
    });
  }
}
