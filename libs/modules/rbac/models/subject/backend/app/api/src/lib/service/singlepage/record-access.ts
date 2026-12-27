import { route as storeOwnerRoute } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import { route as settlementRoute } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model";
import { authorization } from "@sps/backend-utils";
import {
  currentCascadeRoot,
  type IRecordAccess,
} from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import { route as filePlacementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route as widgetPlacementRoute } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";

import type { Context } from "hono";
import type { SubjectServiceDependencies } from "./index";

export class Service implements IRecordAccess {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      | "protectedContent"
      | "repository"
      | "isAuthorizedService"
      | "publicationGrants"
      | "recordService"
      | "permissionVisibility"
    >,
  ) {}

  /** Eligibility check for explicit administrative grants and migration. */
  canGrantPublicRead(
    route: string,
    row: { variant?: unknown; privateDigest?: unknown },
  ) {
    if (route === fileRoute) return !row.privateDigest;
    return (
      !row.privateDigest &&
      row.variant !== "bank-price" &&
      !(route === articleRoute && row.variant === "hidden") &&
      row.variant !== "private" &&
      row.variant !== "publication-private" &&
      row.variant !== "publication-private-download" &&
      row.variant !== "publication-protected"
    );
  }

  async createPublicReadPermission(route: string, id: string) {
    const repository = this.subject.repository;
    return repository.inTransaction(async () => {
      const target = this.subject.recordService(route);
      if (!target)
        throw new Error("Validation error. Unknown record collection");
      const row = await target.lockRecord(id);
      if (!row) throw new Error("Not Found error. Record not found");
      if (!this.canGrantPublicRead(route, row)) {
        throw new Error(
          "Permission error. Protected content requires its owning operation",
        );
      }
      const path = route + "/" + row.id;
      await this.subject.protectedContent.issueRecordPermissions([path]);
      const readable =
        await this.subject.permissionVisibility.readableRecordPaths(undefined, [
          path,
        ]);
      if (!readable.has(path)) {
        throw new Error(
          "Conflict error. This record already has a restricted audience",
        );
      }
      return { id: row.id };
    });
  }

  async beforeDestroy(route: string, row: Record<string, unknown>) {
    if (route !== subjectRoute || typeof row.id !== "string") return;
    const { role, subjectsToRoles } = this.subject.module;
    const assignments = await subjectsToRoles.storedAssignments({
      subjectId: row.id,
    });
    const personal = await role.personalRoles(
      assignments.map((link) => link.roleId),
    );
    return async () => {
      for (const owned of personal) {
        const retained = await subjectsToRoles.storedAssignments({
          roleId: owned.id,
        });
        await role.removePersonalRole(owned, retained.length > 0);
      }
    };
  }

  async lifecycle(
    action: "delete" | "restore" | "destroy",
    route: string,
    row: Record<string, any>,
  ) {
    if (action === "destroy") return;
    if (route === storeOwnerRoute) {
      return this.subject.module.subjectsToEcommerceModuleStores.ownerChanged({
        variant: row.variant,
        subjectId: row.subjectId,
        ecommerceModuleStoreId: row.ecommerceModuleStoreId,
      });
    }
    if (route === settlementRoute) {
      return this.subject.modules.ecommerce.storesToBillingModuleWallets.settlementChanged(
        {
          variant: row.variant,
          storeId: row.storeId,
          walletId: row.walletId,
        },
      );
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
      const blog = this.subject.modules.blog;
      const [widgets, files] = await Promise.all([
        blog.articlesToWebsiteBuilderModuleWidgets.retainedForArticle(row.id),
        blog.articlesToFileStorageModuleFiles.retainedForArticle(row.id),
      ]);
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
    } else if (route === widgetPlacementRoute) {
      await this.subject.publicationGrants.synchronizeWidget(
        {
          id: row.id,
          websiteBuilderModuleWidgetId: row.websiteBuilderModuleWidgetId,
        },
        restore,
        deletingArticleId,
      );
    } else if (route === filePlacementRoute) {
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
      await this.subject.permissionVisibility.recordVisibility(subjectId);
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
