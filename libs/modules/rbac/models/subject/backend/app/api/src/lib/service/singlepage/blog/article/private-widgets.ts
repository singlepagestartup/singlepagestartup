import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import {
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  blogArticlePrivateWidgetsPath,
  type IArticlePrivateWidgetChange,
  type IArticlePrivateWidgetSettings,
} from "@sps/rbac/models/subject/sdk/model";
import {
  route as widgetRoute,
  type IModel as IWidget,
} from "@sps/website-builder/models/widget/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { z } from "zod";

const node = z.object({
  type: z.enum([
    "doc",
    "paragraph",
    "heading",
    "bulletList",
    "orderedList",
    "listItem",
    "blockquote",
    "codeBlock",
    "hardBreak",
    "horizontalRule",
    "text",
    "copyButton",
  ]),
  content: z.array(z.unknown()).optional(),
  text: z.string().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

function isTextDocument(value: string) {
  if (!value) {
    return true;
  }
  let document: unknown;
  try {
    document = JSON.parse(value);
  } catch {
    return false;
  }

  const root = node.safeParse(document);
  if (!root.success || root.data.type !== "doc" || !root.data.content?.length) {
    return false;
  }

  const pending = root.data.content.map((child) => ({ child, depth: 1 }));
  let text = false;
  while (pending.length > 0) {
    const entry = pending.pop()!;
    const parsed = node.safeParse(entry.child);
    if (entry.depth > 60 || !parsed.success || parsed.data.type === "doc") {
      return false;
    }
    const data = parsed.data;
    if (data.type === "text") {
      if (typeof data.text !== "string") {
        return false;
      }
      text ||= Boolean(data.text.trim());
    }
    if (data.type === "copyButton" && typeof data.attrs?.text === "string") {
      text ||= Boolean(data.attrs.text.trim());
    }
    for (const child of data.content ?? []) {
      pending.push({ child, depth: entry.depth + 1 });
    }
  }
  return text;
}

const title = z.string().trim().max(512);
const description = z.string().trim().max(65_536).refine(isTextDocument);
export const privateArticleWidgetTextSchema = z.strictObject({
  title: z.strictObject({ en: title.default(""), ru: title.default("") }),
  description: z
    .strictObject({
      en: description.default(""),
      ru: description.default(""),
    })
    .refine(({ en, ru }) => Boolean(en || ru)),
});

function placementPath(id: string) {
  return `${placementRoute}/${id}`;
}

function widgetPath(id: string) {
  return `${widgetRoute}/${id}`;
}

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "authorPublications" | "isAdmin" | "protectedContent" | "repository"
    >,
  ) {}

  private get placements() {
    return this.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  }

  private get widgets() {
    return this.subject.modules.websiteBuilder.widget;
  }

  protected async article(articleId: string) {
    const article = await this.subject.modules.blog.article.findById({
      id: articleId,
    });
    if (article?.variant !== privateContentArticleVariant) {
      throw new Error("Not Found error. Article not found");
    }
    return article;
  }

  private requireSubject(subjectId?: string) {
    if (!subjectId) {
      throw new Error(
        "Authentication error. Sign in to read private Article Widgets",
      );
    }
    return subjectId;
  }

  private async canReadPlacement(placement: IPlacement, subjectId: string) {
    const article = await this.subject.modules.blog.article.findById({
      id: placement.articleId,
    });
    const paths = [
      placementPath(placement.id),
      widgetPath(placement.websiteBuilderModuleWidgetId),
    ];
    if (article?.variant === privatePublicationArticleVariant) {
      return this.subject.authorPublications.privateWidgetAccess(
        subjectId,
        article.id,
        paths,
      );
    }
    if (article?.variant === privateContentArticleVariant) {
      return this.subject.protectedContent.hasGrants(
        subjectId,
        [blogArticlePrivateWidgetsPath(article.id), ...paths],
        "GET",
      );
    }
    return false;
  }

  readProtectedPlacement(id: string, subjectId?: string, operator = false) {
    return withConsistencySnapshot(async () => {
      const placement = await this.placements.privatePlacementById(id);
      if (!placement) {
        return undefined;
      }
      if (operator) {
        return placement;
      }
      const readerId = this.requireSubject(subjectId);
      if (await this.subject.isAdmin(readerId)) {
        return placement;
      }
      const [widget] = await this.widgets.findProtectedByIds([
        placement.websiteBuilderModuleWidgetId,
      ]);
      if (widget && (await this.canReadPlacement(placement, readerId))) {
        return placement;
      }
      throw new Error(
        "Permission error. Private Article Widget placement is unavailable",
      );
    });
  }

  readProtectedWidget(id: string, subjectId?: string, operator = false) {
    return withConsistencySnapshot(async () => {
      const [widget] = await this.widgets.findProtectedByIds([id]);
      if (!widget) {
        return undefined;
      }
      if (operator) {
        return this.widgetContent(widget);
      }
      const readerId = this.requireSubject(subjectId);
      if (await this.subject.isAdmin(readerId)) {
        return this.widgetContent(widget);
      }
      const placements = await this.placements.privatePlacementsForWidget(id);
      for (const placement of placements) {
        if (await this.canReadPlacement(placement, readerId)) {
          return this.widgetContent(widget);
        }
      }
      throw new Error("Permission error. Protected Widget is unavailable");
    });
  }

  private async widgetContent(widget: IWidget) {
    const material = await this.widgets.publicationMaterial(widget.id);
    return material ? { ...widget, material } : widget;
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
    const roleIds = [...new Set(links.map(({ roleId }) => roleId))];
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
          for (const roleId of roles) {
            if (!remainingRoles.has(roleId)) {
              await grants.setRole(
                widgetPath(widgetId),
                ["GET"],
                roleId,
                grant,
              );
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

  migrateArticleWidgetGrants(articleId: string) {
    return this.subject.modules.blog.article.withArticleWriteLock(
      articleId,
      async () => {
        const article = await this.subject.modules.blog.article.findById({
          id: articleId,
        });
        if (
          article?.variant !== privateContentArticleVariant &&
          article?.variant !== privatePublicationArticleVariant
        ) {
          return;
        }
        const { links } = await this.grants(articleId);
        if (!links.length) {
          return;
        }
        let roleIds = links.map(({ roleId }) => roleId);
        if (article.variant === privatePublicationArticleVariant) {
          const currentRoles =
            await this.subject.authorPublications.privateWidgetProductRoles(
              articleId,
            );
          roleIds = roleIds.filter((roleId) => currentRoles.has(roleId));
        }
        const placements = await this.placements.privatePlacements(articleId);
        const { permissions } = await this.subject.protectedContent.grants(
          placements.map(({ id }) => placementPath(id)),
          ["GET"],
        );
        const initializedPaths = new Set(permissions.map(({ path }) => path));
        const pending = placements.filter(
          ({ id }) => !initializedPaths.has(placementPath(id)),
        );
        const widgets = await this.placements.privateWidgets(pending);
        if (widgets.length !== pending.length) {
          throw new Error(
            "Conflict error. Private Article placement must link a protected Widget",
          );
        }
        await this.setPlacementRoles(pending, roleIds, true);
        if (article.variant === privatePublicationArticleVariant) {
          const rolePermissions =
            this.subject.module.role.module.rolesToPermissions;
          for (const { id } of links) {
            await rolePermissions.delete({ id });
          }
        }
      },
    );
  }

  async migrateWidgetGrants() {
    const permission = this.subject.module.role.module.permission;
    const articlePathPattern = blogArticlePrivateWidgetsPath("").replace(
      "//",
      "/%/",
    );
    const batchSize = 100;
    let afterId: string | undefined;
    let permissions;
    do {
      permissions = await permission.find({
        params: {
          filters: {
            and: [
              { column: "type", method: "eq", value: "HTTP" },
              { column: "method", method: "eq", value: "GET" },
              { column: "path", method: "like", value: articlePathPattern },
              ...(afterId
                ? [{ column: "id", method: "gt" as const, value: afterId }]
                : []),
            ],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
          limit: batchSize,
        },
      });
      for (const { id, path } of permissions) {
        const articleId = path.split("/").at(-2);
        if (
          articleId &&
          UUID_VALUE_REGEX.test(articleId) &&
          path === blogArticlePrivateWidgetsPath(articleId)
        ) {
          await this.migrateArticleWidgetGrants(articleId);
        }
        afterId = id;
      }
    } while (permissions.length === batchSize);
  }

  change(articleId: string, data: IArticlePrivateWidgetChange) {
    return this.subject.modules.blog.article.withArticleWriteLock(
      articleId,
      async () => {
        await this.article(articleId);
        switch (data.action) {
          case "create": {
            await this.setRole(articleId, data.roleId, true);
            const existing = await this.placements.privatePlacements(articleId);
            const { links } = await this.grants(articleId);
            const { placement } = await this.placements.createPrivateTextWidget(
              {
                articleId,
                ...data,
              },
            );
            await this.setPlacementRoles(
              [...existing, placement],
              [data.roleId],
              true,
            );
            await this.setPlacementRoles(
              [placement],
              links.map(({ roleId }) => roleId),
              true,
            );
            break;
          }
          case "update":
            await this.placements.updatePrivateTextWidget({
              articleId,
              ...data,
            });
            break;
          case "grant":
          case "revoke": {
            const grant = data.action === "grant";
            await this.setRole(articleId, data.roleId, grant);
            const placements =
              await this.placements.privatePlacements(articleId);
            await this.setPlacementRoles(placements, [data.roleId], grant);
            break;
          }
        }
        return this.settings(articleId);
      },
    );
  }
}
