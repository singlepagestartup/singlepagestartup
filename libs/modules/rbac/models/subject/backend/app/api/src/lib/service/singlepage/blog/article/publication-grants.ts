import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model";
import { isDeepStrictEqual } from "node:util";
import {
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { route as filePlacementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

function placementPath(id: string) {
  return `${placementRoute}/${id}`;
}

function widgetPath(id: string) {
  return `${widgetRoute}/${id}`;
}

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "protectedContent" | "repository"
    >,
  ) {}

  private get placements() {
    return this.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  }

  async assertGrantedRoles(
    placements: readonly IPlacement[],
    filePlacementIds: readonly string[],
    roleIds: readonly string[],
  ) {
    if (!roleIds.length || (!placements.length && !filePlacementIds.length)) {
      return;
    }
    const paths = [
      ...placements.map(({ id }) => placementPath(id)),
      ...filePlacementIds.map((id) => `${filePlacementRoute}/${id}`),
    ];
    const { permissions, links } = await this.subject.protectedContent.grants(
      paths,
      ["GET"],
    );
    const expected = new Set(roleIds);
    const rolesByPermission = new Map<string, Set<string>>();
    for (const { roleId, permissionId } of links) {
      const roles = rolesByPermission.get(permissionId) ?? new Set<string>();
      roles.add(roleId);
      rolesByPermission.set(permissionId, roles);
    }
    if (
      permissions.length !== paths.length ||
      new Set(permissions.map(({ path }) => path)).size !== paths.length ||
      permissions.some(
        ({ id }) => !isDeepStrictEqual(rolesByPermission.get(id), expected),
      )
    ) {
      throw new Error(
        "Conflict error. Publication role does not match the existing grants",
      );
    }
  }

  async synchronizeWidget(
    placement: Pick<IPlacement, "id" | "websiteBuilderModuleWidgetId">,
    restore: boolean,
    deletedArticleId?: string,
  ) {
    const { links } = await this.subject.protectedContent.grants(
      [placementPath(placement.id)],
      ["GET"],
    );
    const roles = links.map(({ roleId }) => roleId);
    await this.setPlacementRoles(
      [placement],
      roles,
      restore,
      deletedArticleId,
      true,
    );
  }

  async synchronizeFile(
    id: string,
    fileId: string,
    restore: boolean,
    deletedArticleId?: string,
  ) {
    const grants = this.subject.protectedContent;
    await this.subject.repository.withArticleFileLock(
      ["article-file-grants:" + fileId],
      async () => {
        const { links } = await grants.grants(
          [filePlacementRoute + "/" + id],
          ["GET"],
        );
        if (!links.length) return;
        const remaining =
          await this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
            [fileId],
          );
        const others = await grants.grants(
          remaining
            .filter(
              (row) => row.id !== id && row.articleId !== deletedArticleId,
            )
            .map((row) => filePlacementRoute + "/" + row.id),
          ["GET"],
        );
        const retained = new Set(others.links.map((row) => row.roleId));
        for (const { roleId } of links) {
          if (!restore && retained.has(roleId)) continue;
          await grants.setRole(
            fileRoute + "/" + fileId,
            ["GET"],
            roleId,
            restore,
          );
          await grants.setRole(
            protectedFileContentPath("me", fileId),
            ["GET", "HEAD"],
            roleId,
            restore,
          );
        }
      },
    );
  }

  async setPlacementRoles(
    placements: readonly Pick<
      IPlacement,
      "id" | "websiteBuilderModuleWidgetId"
    >[],
    roleIds: Iterable<string>,
    grant: boolean,
    deletedArticleId?: string,
    keepPlacement = false,
  ) {
    const roles = [...new Set(roleIds)];
    if (!placements.length || !roles.length) {
      return;
    }
    const widgetPlacements = new Map<string, string[]>();
    for (const { id, websiteBuilderModuleWidgetId } of placements) {
      const paths = widgetPlacements.get(websiteBuilderModuleWidgetId) ?? [];
      paths.push(placementPath(id));
      widgetPlacements.set(websiteBuilderModuleWidgetId, paths);
    }
    const widgetIds = [...widgetPlacements.keys()];
    const placementIds = new Set(placements.map(({ id }) => id));
    const grants = this.subject.protectedContent;
    await this.subject.repository.withArticleFileLock(
      widgetIds.map((id) => `article-widget-grants:${id}`),
      async () => {
        if (grant) {
          for (const [widgetId, placementPaths] of widgetPlacements) {
            const children =
              await this.subject.modules.websiteBuilder.widget.publicationRecordPaths(
                widgetId,
              );
            await grants.issueRecordPermissions(
              [
                ...(keepPlacement ? [] : placementPaths),
                widgetPath(widgetId),
                ...children,
              ],
              roles,
            );
          }
          return;
        }
        if (!keepPlacement)
          for (const placement of placements) {
            for (const roleId of roles) {
              await grants.setRole(
                placementPath(placement.id),
                ["GET"],
                roleId,
                false,
              );
            }
          }
        for (const widgetId of widgetIds) {
          const remainingRoles = new Set<string>();
          const otherPlacements =
            await this.placements.placementsForWidget(widgetId);
          const remainingPaths = otherPlacements
            .filter(
              ({ id, articleId }) =>
                !placementIds.has(id) && articleId !== deletedArticleId,
            )
            .map(({ id }) => placementPath(id));
          const { links } = await grants.grants(remainingPaths, ["GET"]);
          for (const { roleId } of links) {
            remainingRoles.add(roleId);
          }
          const paths = [
            widgetPath(widgetId),
            ...(await this.subject.modules.websiteBuilder.widget.publicationRecordPaths(
              widgetId,
            )),
          ];
          for (const roleId of roles) {
            if (remainingRoles.has(roleId)) {
              continue;
            }
            for (const path of paths) {
              await grants.setRole(path, ["GET"], roleId, false);
            }
          }
        }
      },
    );
  }

  async revokePlacementGrants(
    placements: readonly IPlacement[],
    roleIds: readonly string[],
    deletedArticleId?: string,
  ) {
    await this.setPlacementRoles(placements, roleIds, false, deletedArticleId);
    await this.subject.protectedContent.removeRecordPermissions(
      placements.map(({ id }) => placementPath(id)),
    );
  }
}
