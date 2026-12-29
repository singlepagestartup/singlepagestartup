import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  retainedForArticle(articleId: string) {
    return this.repository.retainedForArticle(articleId);
  }

  publicationImageScope() {
    return this.repository.visibleMedia();
  }

  storedForFile(fileId: string) {
    return this.repository.storedForFile(fileId);
  }

  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  async privatePlacements(articleId: string, fileId?: string) {
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "articleId", method: "eq", value: articleId },
            ...(fileId
              ? [
                  {
                    column: "fileStorageModuleFileId",
                    method: "eq" as const,
                    value: fileId,
                  },
                ]
              : []),
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    const files =
      await this.modules.fileStorage.file.privateContent.metadataByIds(
        links.map((link) => link.fileStorageModuleFileId),
      );
    const ids = new Set(files.map((file) => file.id));
    // Cover and inline placements belong to the image editor. This selects editor slots only.
    return links.filter(
      (link) =>
        ids.has(link.fileStorageModuleFileId) &&
        ![
          "default",
          "guide-cover",
          "inline-image",
          "inline-video",
          "inline-download",
          "hidden",
        ].includes(link.variant),
    );
  }

  placementsForFiles(fileIds: string[]) {
    if (!fileIds.length) {
      return Promise.resolve([]);
    }
    return this.find({
      params: {
        filters: {
          and: [
            {
              column: "fileStorageModuleFileId",
              method: "inArray",
              value: fileIds,
            },
          ],
        },
      },
    });
  }
}
