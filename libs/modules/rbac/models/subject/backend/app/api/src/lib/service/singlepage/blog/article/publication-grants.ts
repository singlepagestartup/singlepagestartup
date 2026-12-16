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

  async setPlacementRoles(
    placements: readonly IPlacement[],
    roleIds: Iterable<string>,
    grant: boolean,
    deletedArticleId?: string,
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
              [...placementPaths, widgetPath(widgetId), ...children],
              roles,
            );
          }
          return;
        }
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
    await this.subject.repository.removeRecordPermissions(
      placements.map(({ id }) => placementPath(id)),
    );
  }
}
