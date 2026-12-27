import { Table as ArticleWidget } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { Table as ArticleFile } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import { publicPublicationImageVariant } from "@sps/file-storage/models/file/sdk/model";
import { Table as StoredFile } from "@sps/file-storage/models/file/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  privateArticleFileVariants,
  publicationInlineImagePlacementVariant,
  publicationInlineVideoPlacementVariant,
  publicationInlineDownloadPlacementVariant,
  route as filePlacementRoute,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { alias } from "drizzle-orm/pg-core";
import { Table as RecordPermission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RecordRolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as RecordRole } from "@sps/rbac/models/role/backend/repository/database";
import { VisibilityQueries } from "./visibility";
import { Table as RecordSubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { activeRecord, trackRepositoryRead } from "@sps/shared-backend-api";
import {
  and,
  eq,
  exists,
  inArray,
  isNull,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export class PublicationQueries {
  constructor(private readonly db: PostgresJsDatabase<any>) {}

  publicationImageScope() {
    return {
      track: (db: PostgresJsDatabase<any>) =>
        trackRepositoryRead(ArticleFile, db),
      condition: exists(
        this.db
          .select({ id: ArticleFile.id })
          .from(ArticleFile)
          .where(
            and(
              activeRecord(ArticleFile),
              or(
                and(
                  eq(ArticleFile.variant, "default"),
                  eq(StoredFile.variant, publicPublicationImageVariant),
                ),
                inArray(ArticleFile.variant, [
                  publicationInlineImagePlacementVariant,
                  publicationInlineVideoPlacementVariant,
                  publicationInlineDownloadPlacementVariant,
                ]),
              ),
              eq(ArticleFile.fileStorageModuleFileId, StoredFile.id),
            ),
          ),
      ),
    };
  }

  /** A direct grant may outlive a publication. A role granted through its placement may not. */
  async hasIndependentFileGrant(
    subjectId: string,
    fileId: string,
    path: string,
    method: string,
  ) {
    await Promise.all([
      trackRepositoryRead(RecordPermission, this.db),
      new VisibilityQueries(this.db).trackRoleAssignments(subjectId),
      trackRepositoryRead(ArticleFile, this.db, {
        and: [
          { column: "fileStorageModuleFileId", method: "eq", value: fileId },
        ],
      }),
    ]);
    const placement = alias(RecordPermission, "placement_permission");
    const inherited = alias(RecordRolePermission, "placement_role");
    // Include historical grants, even when the placement or its article is hidden.
    const fromPlacement = this.db
      .select({ id: inherited.id })
      .from(ArticleFile)
      .innerJoin(
        placement,
        eq(
          placement.path,
          sql`${filePlacementRoute + "/"}::text || ${ArticleFile.id}::text`,
        ),
      )
      .innerJoin(inherited, eq(inherited.permissionId, placement.id))
      .where(
        and(
          eq(ArticleFile.fileStorageModuleFileId, fileId),
          inArray(ArticleFile.variant, [...privateArticleFileVariants]),
          eq(placement.type, "HTTP"),
          eq(placement.method, "GET"),
          eq(inherited.roleId, RecordRolePermission.roleId),
        ),
      );
    const [grant] = await this.db
      .select({ id: RecordRolePermission.id })
      .from(RecordRolePermission)
      .innerJoin(
        RecordPermission,
        eq(RecordPermission.id, RecordRolePermission.permissionId),
      )
      .innerJoin(
        RecordSubjectRole,
        eq(RecordSubjectRole.roleId, RecordRolePermission.roleId),
      )
      .innerJoin(
        RecordRole,
        and(
          eq(RecordRole.id, RecordSubjectRole.roleId),
          activeRecord(RecordRole),
        ),
      )
      .where(
        and(
          activeRecord(RecordPermission),
          activeRecord(RecordRolePermission),
          activeRecord(RecordSubjectRole),
          eq(RecordSubjectRole.subjectId, subjectId),
          eq(RecordPermission.type, "HTTP"),
          eq(RecordPermission.method, method),
          eq(RecordPermission.path, path),
          notExists(fromPlacement),
        ),
      )
      .limit(1);
    return Boolean(grant);
  }

  /** The parent has just been hidden. Retain active placement IDs for grant recalculation. */
  async publicationPlacements(articleId: string) {
    await trackRepositoryRead(ArticleWidget, this.db, {
      and: [{ column: "articleId", method: "eq", value: articleId }],
    });
    await trackRepositoryRead(ArticleFile, this.db, {
      and: [{ column: "articleId", method: "eq", value: articleId }],
    });
    const widgets = await this.db
      .select()
      .from(ArticleWidget)
      .where(
        and(
          eq(ArticleWidget.articleId, articleId),
          isNull(ArticleWidget.deletedAt),
          eq(ArticleWidget.variant, privateArticleWidgetPlacementVariant),
        ),
      );
    const files = await this.db
      .select()
      .from(ArticleFile)
      .where(
        and(
          eq(ArticleFile.articleId, articleId),
          isNull(ArticleFile.deletedAt),
          inArray(ArticleFile.variant, [...privateArticleFileVariants]),
        ),
      );
    return { widgets, files };
  }
}
