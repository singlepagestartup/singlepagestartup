import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import {
  blogArticlePrivateWidgetsPath,
  type IArticlePrivateWidgetChange,
  type IArticlePrivateWidgets,
  type IArticlePrivateWidgetSettings,
} from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import { withConsistencySnapshot } from "@sps/shared-backend-api";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "authorPublications" | "protectedContent"
    >,
  ) {}

  private get placements() {
    return this.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  }

  protected async article(articleId: string, publicReader = false) {
    const article = await this.subject.modules.blog.article.findById({
      id: articleId,
    });
    if (
      !article ||
      (article.variant !== privateContentArticleVariant &&
        !(publicReader && article.variant === privatePublicationArticleVariant))
    ) {
      throw new Error("Not Found error. Article not found");
    }
    return article;
  }

  async read(
    articleId: string,
    subjectId: string,
  ): Promise<IArticlePrivateWidgets> {
    return withConsistencySnapshot(() =>
      this.readInSnapshot(articleId, subjectId),
    );
  }

  private async readInSnapshot(
    articleId: string,
    subjectId: string,
  ): Promise<IArticlePrivateWidgets> {
    const article = await this.article(articleId, true);
    const placements = await this.placements.privatePlacements(articleId);
    if (placements.length === 0) {
      return { widgets: [], locked: false };
    }

    const granted =
      article.variant === privatePublicationArticleVariant
        ? await this.subject.authorPublications.privateArticleAccess(
            subjectId,
            articleId,
          )
        : await this.subject.protectedContent.hasGrant(
            subjectId,
            blogArticlePrivateWidgetsPath(articleId),
            "GET",
            true,
          );
    if (!granted) {
      return { widgets: [], locked: true };
    }

    const widgets = await this.placements.privateWidgets(placements);
    return { widgets, locked: false };
  }

  protected grants(articleId: string) {
    return this.subject.protectedContent.grants(
      [blogArticlePrivateWidgetsPath(articleId)],
      ["GET"],
    );
  }

  async settings(articleId: string): Promise<IArticlePrivateWidgetSettings> {
    await this.article(articleId);
    const [placements, { links }] = await Promise.all([
      this.placements.privatePlacements(articleId),
      this.grants(articleId),
    ]);
    const roleIds = [
      ...new Set(
        links.filter(({ condition }) => !condition).map(({ roleId }) => roleId),
      ),
    ];
    const widgets = await this.placements.privateWidgets(placements);
    if (roleIds.length === 0) {
      return { widgets, roles: [] };
    }

    const roles = await this.subject.module.role.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: roleIds }] },
        orderBy: {
          and: [
            { column: "title", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    return { widgets, roles: roles.map(({ id, title }) => ({ id, title })) };
  }

  protected async setRole(articleId: string, roleId: string, grant: boolean) {
    const role = await this.subject.module.role.findById({ id: roleId });
    if (!role) {
      throw new Error("Not Found error. Role not found");
    }

    await this.subject.protectedContent.setRole(
      blogArticlePrivateWidgetsPath(articleId),
      ["GET"],
      roleId,
      grant,
    );
  }

  change(articleId: string, data: IArticlePrivateWidgetChange) {
    return this.subject.modules.blog.article.withArticleWriteLock(
      articleId,
      async () => {
        await this.article(articleId);
        switch (data.action) {
          case "create":
            await this.setRole(articleId, data.roleId, true);
            await this.placements.createPrivateTextWidget({
              articleId,
              ...data,
            });
            break;
          case "update":
            await this.placements.updatePrivateTextWidget({
              articleId,
              ...data,
            });
            break;
          case "grant":
          case "revoke":
            await this.setRole(articleId, data.roleId, data.action === "grant");
            break;
        }
        return this.settings(articleId);
      },
    );
  }
}
