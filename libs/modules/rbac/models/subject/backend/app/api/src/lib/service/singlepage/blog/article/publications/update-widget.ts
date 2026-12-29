import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import {
  samePublicationMaterial,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import { isDeepStrictEqual } from "node:util";

import { articleUnavailable } from "./utils";
import type { Service as Publications, IWidgetScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(scope: IWidgetScope, input: IPublicationWidgetInput) {
    if (!scope.placementId) {
      return articleUnavailable();
    }
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.privateArticle(scope);
      const service =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const placements = await service.privatePlacements(article.id);
      const owners = await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const prepared = await this.publications.prepareWidget(
        scope,
        input,
        article,
        placements,
        scope.placementId,
      );
      if (!prepared?.previous) {
        return articleUnavailable();
      }
      const { data, previous, previousMaterial } = prepared;
      const ownerId = owners.get(previous.websiteBuilderModuleWidgetId);
      if (!ownerId) {
        return articleUnavailable();
      }
      const { placement } = await service.updatePrivateTextWidget({
        ...data,
        placementId: previous.id,
        exclusive: true,
        owner: { route: widgetOwnerRoute, id: ownerId },
      });
      const widgetId = placement.websiteBuilderModuleWidgetId;
      const widgetService =
        this.publications.subject.modules.websiteBuilder.widget;
      if (
        input.material !== undefined &&
        !samePublicationMaterial(previousMaterial, input.material)
      ) {
        const previousPaths = previousMaterial
          ? await widgetService.publicationRecordPaths(widgetId)
          : [];
        if (previousPaths.length) {
          const root = `${widgetRoute}/${widgetId}`;
          const { permissions, links } =
            await this.publications.subject.protectedContent.grants(
              [root, ...previousPaths],
              ["GET"],
            );
          const rolesFor = (path: string) => {
            const id = permissions.find((p) => p.path === path)?.id;
            return new Set(
              links
                .filter((link) => link.permissionId === id)
                .map((link) => link.roleId),
            );
          };
          const expected = rolesFor(root);
          if (
            !expected.size ||
            previousPaths.some(
              (path) => !isDeepStrictEqual(rolesFor(path), expected),
            )
          ) {
            throw new Error(
              "Conflict error. Review individual permissions before replacing publication material",
            );
          }
        }
        if (previousMaterial) {
          await this.publications.preserveMaterialFileScope(
            article.id,
            [previous],
            previousMaterial,
          );
        }
        await widgetService.replacePublicationMaterial(
          widgetId,
          input.material,
        );
        await this.publications.subject.protectedContent.removeRecordPermissions(
          previousPaths,
        );
        if (input.material) {
          const eligible = await this.publications.rolesForNewContent(
            scope,
            article,
            placements,
          );
          const { links } =
            await this.publications.subject.protectedContent.grants(
              [`${widgetRoute}/${widgetId}`],
              ["GET"],
            );
          const current = new Set(links.map((link) => link.roleId));
          const roles = eligible.filter((id) => current.has(id));
          if (!roles.length) {
            throw new Error("Conflict error. Missing publication grants");
          }
          await this.publications.subject.protectedContent.issueRecordPermissions(
            await widgetService.publicationRecordPaths(widgetId),
            roles,
          );
        }
      }

      return this.publications.detail(scope, article);
    });
  }
}
