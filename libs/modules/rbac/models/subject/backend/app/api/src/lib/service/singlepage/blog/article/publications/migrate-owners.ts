import { getHttpErrorType } from "@sps/backend-utils";
import { route as placementRoute } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import type { Service as Publications } from "./index";
import { filter } from "./utils";

export class Service {
  constructor(protected readonly publications: Publications) {}

  async execute() {
    const { subject, blog, widgetOwners } = this.publications;
    const assignments = await subject.module.subjectsToBlogModuleArticles.find(
      filter({ variant: "publication" }),
    );
    const service = blog.articlesToWebsiteBuilderModuleWidgets;
    const result = {
      assigned: 0,
      unresolved: [] as string[],
      details: [] as { placementId: string; reason: string }[],
    };
    const flag = (placementId: string, reason: string) => {
      result.unresolved.push(placementId);
      result.details.push({ placementId, reason });
    };

    for (const { blogModuleArticleId: articleId } of assignments) {
      const placements = await service.privatePlacements(articleId);
      if (!placements.length) {
        continue;
      }
      const owner = await this.publications.publicationOwner(articleId);
      const article = await blog.article.findById({ id: articleId });
      if (
        !owner ||
        !article ||
        !this.publications.isPublication(article) ||
        !(
          await this.publications.ownedProfiles(
            owner.subjectId,
            owner.profileId,
          )
        ).length
      ) {
        for (const placement of placements) {
          flag(placement.id, "ambiguous-article-owner");
        }
        continue;
      }
      const ownerSinceCreation =
        owner.assignmentDate.getTime() === article.createdAt.getTime() &&
        owner.authorDate.getTime() === article.createdAt.getTime();
      for (const placement of placements) {
        const widgetId = placement.websiteBuilderModuleWidgetId;
        const widgets = subject.modules.websiteBuilder.widget;
        if (!(await widgets.lockRecord(widgetId))) {
          flag(placement.id, "missing-widget");
          continue;
        }
        const widget = await widgets.findById({ id: widgetId });
        const links = await widgetOwners.find(
          filter({ websiteBuilderModuleWidgetId: widgetId }),
        );
        if (
          links.length === 1 &&
          links[0].profileId === owner.profileId &&
          links[0].variant === "publication-owner"
        ) {
          continue;
        }
        if (
          links.length ||
          (await widgetOwners.hasStoredLink(
            "websiteBuilderModuleWidgetId",
            widgetId,
          ))
        ) {
          flag(placement.id, "existing-or-archived-assignment");
          continue;
        }
        // The editor inserted the widget and its first placement in one transaction.
        if (
          !ownerSinceCreation ||
          !widget ||
          widget.variant !== "content-protected-rich" ||
          widget.createdAt.getTime() !== placement.createdAt.getTime() ||
          article.createdAt > placement.createdAt
        ) {
          flag(placement.id, "unverified-creation");
          continue;
        }
        if (!(await service.isExclusivePlacement(widgetId))) {
          flag(placement.id, "shared-widget");
          continue;
        }
        const issue = await this.legacyIssue(
          owner.subjectId,
          placement.id,
          widgetId,
          placement.createdAt,
        );
        if (issue) {
          flag(placement.id, issue);
          continue;
        }
        await widgetOwners.create({
          data: {
            profileId: owner.profileId,
            websiteBuilderModuleWidgetId: widgetId,
            variant: "publication-owner",
          },
        });
        result.assigned++;
      }
    }
    return result;
  }

  protected async legacyIssue(
    subjectId: string,
    placementId: string,
    widgetId: string,
    createdAt: Date,
  ) {
    const access = this.publications.subject.protectedContent;
    const paths = [
      placementRoute + "/" + placementId,
      widgetRoute + "/" + widgetId,
    ];
    const { permissions, links } = await access.grants(paths, ["GET"]);
    if (
      permissions.length !== paths.length ||
      new Set(permissions.map(({ path }) => path)).size !== paths.length
    ) {
      return "ambiguous-read-policy";
    }
    let roleId: string;
    try {
      roleId = await access.existingPersonalRoleId(subjectId);
    } catch (error) {
      if (getHttpErrorType(error).status === 409) {
        return "ambiguous-personal-role";
      }
      throw error;
    }
    const created = createdAt.getTime();
    for (const permission of permissions) {
      const grants = links.filter(
        (link) => link.permissionId === permission.id && link.roleId === roleId,
      );
      if (grants.length !== 1) {
        return "missing-or-ambiguous-author-grant";
      }
      if (
        permission.createdAt.getTime() !== created ||
        permission.updatedAt.getTime() !== created ||
        grants[0].createdAt.getTime() !== created ||
        grants[0].updatedAt.getTime() !== created
      ) {
        return "grants-outside-editor-transaction";
      }
    }
    return undefined;
  }
}
