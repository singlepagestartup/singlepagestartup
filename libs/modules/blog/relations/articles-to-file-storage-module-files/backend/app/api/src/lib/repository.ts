import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { privatePublicationArticleVariant } from "@sps/blog/models/article/sdk/model";
import { and, eq } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  privatePlacements(articleId: string, fileId?: string) {
    return this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "private" },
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

  async isPublicationAttachment(fileId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "fileStorageModuleFileId", method: "eq", value: fileId }],
    });
    await trackRepositoryRead(Article, this.db);
    const [placement] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .innerJoin(Article, eq(Article.id, Table.articleId))
      .where(
        and(
          eq(Table.fileStorageModuleFileId, fileId),
          eq(Table.variant, "private"),
          eq(Article.variant, privatePublicationArticleVariant),
        ),
      )
      .limit(1);
    return Boolean(placement);
  }
}
