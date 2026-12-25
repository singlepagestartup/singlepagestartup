import { authorization } from "@sps/backend-utils";
import type { IRecordAccess } from "@sps/shared-backend-api";
import {
  RBAC_PRIVILEGED_CONTEXT_KEY,
  publicationPrivateMaterialVariant,
} from "@sps/shared-utils";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import { route as filePlacementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  route as widgetPlacementRoute,
  privateArticleWidgetPlacementVariant,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  route as fileRoute,
  privatePublicationFileVariant,
  publicPublicationImagePath,
} from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import type { SubjectServiceDependencies } from "./index";

export class Service implements IRecordAccess {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      | "repository"
      | "isAuthorizedService"
      | "publicationGrants"
      | "socialChatSettings"
    >,
  ) {}

  /**
   * Preserve legacy seed and admin creation defaults, including downstream
   * private rows. New private commands disable initial public grants explicitly.
   * Exact permissions take precedence when reading persisted records.
   */
  startsPublic(row: { variant?: unknown; privateDigest?: unknown }) {
    return (
      !row.privateDigest &&
      row.variant !== privateArticleWidgetPlacementVariant &&
      row.variant !== protectedTextWidgetVariant &&
      row.variant !== publicationPrivateMaterialVariant &&
      row.variant !== privatePublicationFileVariant
    );
  }

  async create(route: string, record: Record<string, unknown>) {
    if (typeof record.id !== "string") {
      throw new Error("Missing record identifier");
    }
    if (!this.startsPublic(record)) {
      return;
    }
    await this.subject.repository.issueRecordPermissions([
      `${route}/${record.id}`,
    ]);
  }

  remove(path: string) {
    return this.subject.repository.removeRecordPermissions([path]);
  }

  async beforeDestroy(route: string, row: Record<string, any>) {
    if (route === chatRoute) {
      await this.subject.socialChatSettings.beforeDestroy(row.id);
    }
  }

  async lifecycle(
    action: "delete" | "restore" | "destroy",
    route: string,
    row: Record<string, any>,
  ) {
    if (action === "destroy") {
      await this.subject.repository.removeDestroyedRecordAccess(route, row.id);
      if (route === fileRoute) {
        await this.subject.repository.removeRecordPermissions([
          protectedFileContentPath("me", row.id),
        ]);
      }
      if (route === articleRoute) {
        const files = await this.subject.repository.ownedPublicationImages(
          row.id,
        );
        for (const file of files) {
          if (
            file.file ===
            publicPublicationImagePath(file.id).slice("/public".length)
          ) {
            await this.subject.modules.fileStorage.file.removePublicationImage(
              file,
            );
          }
        }
      }
      return;
    }
    const restore = action === "restore";
    if (route === articleRoute) {
      const { widgets, files } =
        await this.subject.repository.publicationPlacements(row.id);
      for (const placement of widgets) {
        await this.subject.publicationGrants.synchronizeWidget(
          placement,
          restore,
        );
      }
      for (const placement of files) {
        await this.subject.publicationGrants.synchronizeFile(
          placement.id,
          placement.fileStorageModuleFileId,
          restore,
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
      );
    } else if (route === filePlacementRoute && row.variant === "private") {
      await this.subject.publicationGrants.synchronizeFile(
        row.id,
        row.fileStorageModuleFileId,
        restore,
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
          route,
        );
      const permission = await pendingFallback;
      return visibility(collection, id, {
        fallback: permission && {
          collection: route,
          permissionId: permission.id,
          permissionPath: permission.path,
        },
      });
    };
  }
}
