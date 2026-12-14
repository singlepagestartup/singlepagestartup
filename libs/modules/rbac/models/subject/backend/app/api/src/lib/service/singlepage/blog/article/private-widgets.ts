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
import { z } from "zod";
import { POPULATE_LIMITS } from "@sps/shared-utils";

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
    const placements = await this.placements.privatePlacements(
      articleId,
      POPULATE_LIMITS.rows + 1,
    );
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

    const widgets =
      await this.subject.modules.blog.article.populatePrivateWidgets(
        article,
        placements,
      );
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
