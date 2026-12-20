import {
  listContentEntityRefs,
  requireContentEntityDescriptor,
  summarizeContentEntity,
} from "./registry";
import {
  defineMarkdownModel,
  type IContentModel,
} from "@sps/shared-frontend-api";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";
import { content as articleContent } from "@sps/blog/models/article/frontend/markdown";
import { privateContentArticleVariant } from "@sps/blog/models/article/sdk/model";

jest.mock("server-only", () => ({}), { virtual: true });

jest.mock("@sps/blog/models/article/sdk/model/src/lib/variants/startup", () => ({
  variants: [
    ...jest.requireActual(
      "@sps/blog/models/article/sdk/model/src/lib/variants/singlepage",
    ).variants,
    "project-article",
  ],
}));

jest.mock("@sps/rbac/models/action/sdk/model/src/lib/variants/startup", () => ({
  variants: [
    ...jest.requireActual(
      "@sps/rbac/models/action/sdk/model/src/lib/variants/singlepage",
    ).variants,
    "operation",
  ],
}));

describe("content relation discovery", () => {
  it("discovers the profile article relation through its SDK entry points", () => {
    const relation = listContentEntityRefs().find(
      (entity) => entity.key === "social.profiles-to-blog-module-articles",
    );
    expect(relation).toMatchObject({
      kind: "relation",
      module: "social",
      name: "profiles-to-blog-module-articles",
      modelImportPath:
        "@sps/social/relations/profiles-to-blog-module-articles/sdk/model",
      serverImportPath:
        "@sps/social/relations/profiles-to-blog-module-articles/sdk/server",
    });
    expect(relation?.operations).toEqual([
      "find",
      "count",
      "get",
      "create",
      "update",
      "delete",
    ]);
  });

  it("describes project article variants without granting Markdown publication", async () => {
    const article = await requireContentEntityDescriptor("blog.article");
    const summary = summarizeContentEntity(article);
    expect(summary.variants).toEqual([
      "hidden",
      "default",
      privateContentArticleVariant,
      "project-article",
    ]);

    const source = "blog/models/article";
    const record = {
      id: "10000000-0000-4000-8000-000000000001",
      variant: "project-article",
      title: { en: "Project article" },
      description: { en: "Private details" },
    };
    const document = (content: IContentModel) =>
      new ContentDocument(
        createContentPolicy({
          blog: { models: { article: content }, relations: {} },
        }),
        defaultContentLimits,
        "/blog/articles",
        "en",
      );

    await expect(document(articleContent).blocks(source, record)).resolves
      .toBeUndefined();
    await expect(
      document(articleContent).blocks(source, {
        ...record,
        variant: privateContentArticleVariant,
      }),
    ).resolves.toBeUndefined();

    const published = defineMarkdownModel(articleContent, {
      variants: { "project-article": { fields: { title: 2 } } },
    });
    await expect(document(published).blocks(source, record)).resolves.toEqual({
      blocks: [{ type: "heading", level: 2, text: "Project article" }],
    });
    const disabled = defineMarkdownModel(published, {
      variants: { "project-article": false },
    });
    await expect(document(disabled).blocks(source, record)).resolves
      .toBeUndefined();
  });

  it("preserves reserved Action validation even if a project lists the variant", async () => {
    const action = await requireContentEntityDescriptor("rbac.action");
    expect(summarizeContentEntity(action).variants).toEqual([
      "hidden",
      "default",
      "operation",
    ]);
    expect(action.insertSchema.safeParse({ variant: "default" }).success).toBe(
      true,
    );
    const rejected = action.insertSchema.safeParse({ variant: "operation" });
    expect(rejected.success).toBe(false);
    if (!rejected.success) {
      expect(rejected.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ message: "Reserved action variant" }),
        ]),
      );
    }
  });
});
