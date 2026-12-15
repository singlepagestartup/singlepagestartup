import {
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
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

  async setPlacementRoles(
    placements: readonly IPlacement[],
    roleIds: Iterable<string>,
    grant: boolean,
  ) {
    const roles = [...new Set(roleIds)];
    if (!placements.length || !roles.length) {
      return;
    }
    const widgetIds = [
      ...new Set(
        placements.map(
          ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
        ),
      ),
    ];
    const placementIds = new Set(placements.map(({ id }) => id));
    const grants = this.subject.protectedContent;
    await this.subject.repository.withArticleFileLock(
      widgetIds.map((id) => `article-widget-grants:${id}`),
      async () => {
        for (const placement of placements) {
          for (const roleId of roles) {
            await grants.setRole(
              placementPath(placement.id),
              ["GET"],
              roleId,
              grant,
            );
          }
        }
        for (const widgetId of widgetIds) {
          const remainingRoles = new Set<string>();
          if (!grant) {
            const otherPlacements =
              await this.placements.privatePlacementsForWidget(widgetId);
            const paths = otherPlacements
              .filter(({ id }) => !placementIds.has(id))
              .map(({ id }) => placementPath(id));
            const { links } = await grants.grants(paths, ["GET"]);
            for (const { roleId } of links) {
              remainingRoles.add(roleId);
            }
          }
          const paths = [
            widgetPath(widgetId),
            ...(await this.subject.modules.websiteBuilder.widget.publicationRecordPaths(
              widgetId,
            )),
          ];
          if (grant) {
            await this.subject.repository.issueRecordPermissions(paths, roles);
          } else {
            for (const roleId of roles) {
              if (remainingRoles.has(roleId)) continue;
              for (const path of paths)
                await grants.setRole(path, ["GET"], roleId, false);
            }
          }
        }
      },
    );
  }

  async revokePlacementGrants(placements: readonly IPlacement[]) {
    const paths = placements.map(({ id }) => placementPath(id));
    const { links } = await this.subject.protectedContent.grants(paths, [
      "GET",
    ]);
    await this.setPlacementRoles(
      placements,
      links.map(({ roleId }) => roleId),
      false,
    );
  }
}
