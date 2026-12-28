import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";
import {
  type IPublicationInlineImageInput,
  type IPublicationUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";

import {
  filter,
  localized,
  articleUnavailable,
  requestedProductIds,
  linkedProductIds,
  groupBy,
} from "./utils";
import type { Service as Publications, IArticleScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  execute(
    scope: IArticleScope,
    input: IPublicationUpdateInput,
    inlineImages: IPublicationInlineImageInput[] = [],
  ) {
    return this.publications.withArticleLock(scope, async () => {
      const article = await this.publications.managedArticle(scope);
      if (input.slug && input.slug !== article.slug) {
        const [existing] = await this.publications.blog.article.find(
          filter({ slug: input.slug }),
        );
        if (existing) {
          throw new Error("Conflict error. Article slug is already in use");
        }
      }
      const widgetService =
        this.publications.blog.articlesToWebsiteBuilderModuleWidgets;
      const widgetGrants = this.publications.subject.publicationGrants;
      const [access, placements, files] = await Promise.all([
        this.publications.accessProducts(article.id),
        widgetService.privatePlacements(article.id),
        this.publications.files(scope.subjectId, article.id),
      ]);
      const ownerIds = await this.publications.assertOwnedWidgets(
        scope.profileId,
        placements,
        true,
      );
      const wasHidden = article.variant === "hidden";
      const hidden = input.hidden ?? wasHidden;
      const statusChanged = hidden !== wasHidden;
      const previousProductIds = linkedProductIds(access);
      const requested = requestedProductIds(input);
      if (input.productId !== undefined && previousProductIds.length > 1) {
        throw new Error(
          "Conflict error. Use productIds to edit a publication with multiple access products",
        );
      }
      const productIds = requested ?? previousProductIds;
      const requestedIds = new Set(input.removedPlacementIds);
      const removedPlacements = placements.filter(({ id }) =>
        requestedIds.has(id),
      );
      const retainedPlacements = placements.filter(
        ({ id }) => !requestedIds.has(id),
      );
      const makePublic = input.visibility === "public";
      // Removing the final block releases its dedicated file placements. Never
      // discard a standalone attachment or a widget added by another editor.
      const hasAttachments = files.some(
        ({ placement }) =>
          placement.variant !== "publication-private" &&
          placement.variant !== "publication-private-download",
      );
      if (
        makePublic &&
        (productIds.length || retainedPlacements.length || hasAttachments)
      ) {
        throw new Error(
          "Conflict error. Publications with protected content or an access product must remain private",
        );
      }
      const resolved = await this.publications.publicationImages.resolve(
        article.id,
        input,
        inlineImages,
        "update",
        localized(article.description),
      );
      let roles: Map<string, string> | undefined;
      if (requested !== undefined || statusChanged) {
        roles = await this.publications.requireRoles(
          scope,
          productIds,
          productIds.filter((id) => !previousProductIds.includes(id)),
        );
      }
      const removesProduct = previousProductIds.some(
        (id) => !productIds.includes(id),
      );
      let removedRoles: string[] = [];
      if (
        removedPlacements.length ||
        removesProduct ||
        statusChanged ||
        (makePublic && files.length)
      ) {
        const { roleIds, productRoles } = await this.publications.existingRoles(
          scope.subjectId,
          wasHidden ? [] : previousProductIds,
          placements,
          files.map(({ placement }) => placement.id),
        );
        if (removedPlacements.length) {
          await this.publications.preserveMaterialFileScope(
            article.id,
            removedPlacements,
          );
          await widgetGrants.revokePlacementGrants(removedPlacements, roleIds);
          await widgetService.removePrivatePlacements(
            article.id,
            removedPlacements.map(({ id }) => id),
            { route: widgetOwnerRoute, ownerIds },
          );
        }
        if (makePublic) {
          for (const { placement } of files) {
            await this.publications.blog.articlesToFileStorageModuleFiles.delete(
              {
                id: placement.id,
              },
            );
          }
        }
        if (roles) {
          const retainedRoles = new Set(hidden ? [] : roles.values());
          removedRoles = productRoles.filter((id) => !retainedRoles.has(id));
        }
      }
      if (roles) {
        const fileIds = makePublic ? [] : files.map(({ file }) => file.id);
        await widgetGrants.setPlacementRoles(
          retainedPlacements,
          removedRoles,
          false,
        );
        for (const roleId of removedRoles) {
          await this.publications.changeFileRole(
            article.id,
            fileIds,
            roleId,
            false,
          );
        }
        const linksByProduct = groupBy(
          access,
          (link) => link.ecommerceModuleProductId,
        );
        for (const [productId, links] of linksByProduct) {
          const discarded = roles.has(productId) ? links.slice(1) : links;
          for (const link of discarded) {
            await this.publications.blog.articlesToEcommerceModuleProducts.delete(
              {
                id: link.id,
              },
            );
          }
        }
        const addedRoleIds: string[] = [];
        for (const [productId, roleId] of roles) {
          if (!linksByProduct.has(productId)) {
            await this.publications.attachProduct(
              article.id,
              hidden ? [] : fileIds,
              productId,
              roleId,
            );
          } else if (wasHidden && !hidden) {
            await this.publications.changeFileRole(
              article.id,
              fileIds,
              roleId,
              true,
            );
          }
          if (!hidden && (wasHidden || !linksByProduct.has(productId))) {
            addedRoleIds.push(roleId);
          }
        }
        await widgetGrants.setPlacementRoles(
          retainedPlacements,
          addedRoleIds,
          true,
        );
      }
      if (input.orderedPlacementIds !== undefined) {
        await widgetService.reorderPrivatePlacements(
          article.id,
          input.orderedPlacementIds,
        );
      }
      if (statusChanged) {
        await this.publications.setDraftAccess(
          scope.subjectId,
          article.id,
          hidden,
        );
      }
      const updated = await this.publications.blog.article.update({
        id: article.id,
        data: this.publications.articleFields(
          {
            ...input,
            description: resolved.description,
          },
          article,
        ),
      });
      if (!updated) {
        return articleUnavailable();
      }
      await this.publications.publicationImages.apply(article.id, resolved);
      return this.publications.detail(scope, updated);
    });
  }
}
