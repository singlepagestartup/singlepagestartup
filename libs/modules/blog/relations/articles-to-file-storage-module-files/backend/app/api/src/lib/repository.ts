import {
  activeRecord,
  trackRepositoryRead,
  DatabaseRepository,
} from "@sps/shared-backend-api";
import {
  and,
  eq,
  exists,
  inArray,
  isNull,
  or,
  type SQLWrapper,
} from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";

import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async retainedForArticle(articleId: string) {
    // A hidden article still owns its non-deleted placements.
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "articleId", method: "eq", value: articleId }],
    });
    return this.db
      .select()
      .from(Table)
      .where(and(eq(Table.articleId, articleId), isNull(Table.deletedAt)));
  }

  visibleMedia() {
    return {
      track: (db: Repository["db"]) => trackRepositoryRead(Table, db),
      condition: (id: SQLWrapper, variant: SQLWrapper) =>
        exists(
          this.db
            .select({ id: Table.id })
            .from(Table)
            .where(
              and(
                activeRecord(Table),
                eq(Table.fileStorageModuleFileId, id),
                or(
                  and(
                    eq(Table.variant, "default"),
                    eq(variant, "publication-inline-image"),
                  ),
                  inArray(Table.variant, [
                    "inline-image",
                    "inline-video",
                    "inline-download",
                  ]),
                ),
              ),
            ),
        ),
    };
  }
  async storedForFile(fileId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "fileStorageModuleFileId", method: "eq", value: fileId }],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.fileStorageModuleFileId, fileId));
  }
}
