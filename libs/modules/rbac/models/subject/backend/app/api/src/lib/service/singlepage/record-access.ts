import { authorization } from "@sps/backend-utils";
import {
  currentCascadeRoot,
  type IRecordAccess,
} from "@sps/shared-backend-api";
import {
  RBAC_PRIVILEGED_CONTEXT_KEY,
  publicationPrivateMaterialVariant,
} from "@sps/shared-utils";
import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import {
  isPrivateArticleFileVariant,
  publicationPrivateDownloadVariant,
  route as filePlacementRoute,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  route as widgetPlacementRoute,
  privateArticleWidgetPlacementVariant,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import type { SubjectServiceDependencies } from "./index";

export class Service implements IRecordAccess {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "isAuthorizedService" | "publicationGrants"
    >,
  ) {}

  /** Eligibility check for explicit administrative grants and migration. */
  canGrantPublicRead(
    route: string,
    row: { variant?: unknown; privateDigest?: unknown },
  ) {
    return (
      !row.privateDigest &&
      row.variant !== "bank-price" &&
      !(route === articleRoute && row.variant === "hidden") &&
      row.variant !== privateArticleWidgetPlacementVariant &&
      row.variant !== publicationPrivateMaterialVariant &&
      row.variant !== publicationPrivateDownloadVariant &&
      row.variant !== privatePublicationFileVariant
    );
  }

  async createPublicReadPermission(route: string, id: string) {
    const repository = this.subject.repository;
    return repository.inTransaction(async () => {
      const row = await repository.lockPermissionTarget(route, id);
      if (!row) throw new Error("Not Found error. Record not found");
      if (!this.canGrantPublicRead(route, row)) {
        throw new Error(
          "Permission error. Protected content requires its owning operation",
        );
      }
      const path = route + "/" + row.id;
      await repository.issueRecordPermissions([path]);
      const readable = await repository.readableRecordPaths(undefined, [path]);
      if (!readable.has(path)) {
        throw new Error(
          "Conflict error. This record already has a restricted audience",
        );
      }
      return { id: row.id };
    });
  }

  async lifecycle(
    action: "delete" | "restore" | "destroy",
    route: string,
    row: Record<string, any>,
  ) {
    if (action === "destroy") {
      // The database trigger revokes grants for the row and its FK cascades.
      await this.subject.module.role.removeOwnerRoles(route, row.id, (roleId) =>
        this.subject.repository.hasStoredRoleAssignment(roleId),
      );
      return;
    }
    const restore = action === "restore";
    // A cascade hides placements before their article. Its other placements
    // are still visible here but cannot retain access on behalf of this article.
    const root =
      !restore &&
      (route === widgetPlacementRoute || route === filePlacementRoute)
        ? currentCascadeRoot()
        : undefined;
    const deletingArticleId =
      root?.route === articleRoute && root.id === row.articleId
        ? root.id
        : undefined;
    if (route === articleRoute) {
      const { widgets, files } =
        await this.subject.repository.publicationPlacements(row.id);
      for (const placement of widgets) {
        await this.subject.publicationGrants.synchronizeWidget(
          placement,
          restore,
          restore ? undefined : row.id,
        );
      }
      for (const placement of files) {
        await this.subject.publicationGrants.synchronizeFile(
          placement.id,
          placement.fileStorageModuleFileId,
          restore,
          restore ? undefined : row.id,
        );
      }
    } else if (
      route === widgetPlacementRoute &&
      row.variant === privateArticleWidgetPlacementVariant
    ) {
      await this.subject.publicationGrants.synchronizeWidget(
        {
          id: row.id,
          websiteBuilderModuleWidgetId: row.websiteBuilderModuleWidgetId,
        },
        restore,
        deletingArticleId,
      );
    } else if (
      route === filePlacementRoute &&
      isPrivateArticleFileVariant(row.variant)
    ) {
      await this.subject.publicationGrants.synchronizeFile(
        row.id,
        row.fileStorageModuleFileId,
        restore,
        deletingArticleId,
      );
    }
  }

  async visibility(
    c: Context | undefined,
    route: string,
  ): ReturnType<IRecordAccess["visibility"]> {
    if (c?.get(RBAC_PRIVILEGED_CONTEXT_KEY)) {
      return () => undefined;
    }
    const token = c && authorization(c);
    let subjectId: string | undefined;
    if (token) {
      subjectId = await this.subject.isAuthorizedService.getSubjectId(token);
    }
    const visibility =
      await this.subject.repository.recordVisibility(subjectId);
    const path = c?.req.path.replace(/\/$/, "");
    const trash = route + "/trash";
    const archived = path === trash || path?.startsWith(trash + "/");
    const resource = archived ? trash : route;
    let pendingFallback:
      | ReturnType<
          typeof this.subject.module.role.module.permission.resolveCollectionReadFallback
        >
      | undefined;
    return async (collection, id) => {
      if (collection !== route) {
        return visibility(collection, id);
      }
      pendingFallback ??=
        this.subject.module.role.module.permission.resolveCollectionReadFallback(
          resource,
        );
      const permission = await pendingFallback;
      return visibility(resource, id, {
        privateGrant: archived,
        fallback: permission && {
          collection: resource,
          permissionId: permission.id,
          permissionPath: permission.path,
        },
      });
    };
  }
}
