import { authorization } from "@sps/backend-utils";
import type { IRecordAccess } from "@sps/shared-backend-api";
import {
  RBAC_PRIVILEGED_CONTEXT_KEY,
  publicationPrivateMaterialVariant,
} from "@sps/shared-utils";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import type { SubjectServiceDependencies } from "./index";

export class Service implements IRecordAccess {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "isAuthorizedService"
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
