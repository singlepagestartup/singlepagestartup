import { createHash } from "node:crypto";
import { type IPublicationFileInput } from "@sps/rbac/models/subject/sdk/model";

import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IArticleScope, input: IPublicationFileInput) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.privateArticle(scope);
      const files = await this.publications.files(scope.subjectId, article.id);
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
          return this.publications.detail(scope, article);
        }
        throw new Error(
          "Conflict error. Publication file position is already in use",
        );
      }
      const placements =
        await this.publications.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          article.id,
        );
      await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const roles = await this.publications.rolesForNewContent(
        scope,
        article,
        placements,
        files.map(({ placement }) => placement.id),
      );
      const file =
        await this.publications.subject.blogArticlePrivateFiles.createAttachment(
          article.id,
          input.file,
          input.orderIndex,
          "publication-protected",
          input.purpose,
        );
      await this.publications.subject.module.subjectsToFileStorageModuleFiles.create(
        {
          data: {
            subjectId: scope.subjectId,
            fileStorageModuleFileId: file.id,
            variant: "publication-owner",
          },
        },
      );
      for (const roleId of roles) {
        await this.publications.changeFileRole(
          article.id,
          [file.id],
          roleId,
          true,
        );
      }
      return this.publications.detail(scope, article);
    });
  }
}
