import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { privateArticleFileVariants } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  privatePlacements(articleId: string, fileId?: string) {
    return this.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "inArray",
              value: [...privateArticleFileVariants],
            },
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
