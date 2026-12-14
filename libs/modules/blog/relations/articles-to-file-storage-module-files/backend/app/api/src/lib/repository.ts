import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { privatePublicationArticleVariant } from "@sps/blog/models/article/sdk/model";
import { and, eq } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async isPublicationAttachment(fileId: string) {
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
