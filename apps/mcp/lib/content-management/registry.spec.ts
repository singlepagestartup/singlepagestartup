import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { createMcpServer } from "../../actions";
import {
  composeMcpCatalog,
  defineTool,
} from "../../content-management/registrations";
import { singlepage } from "../../content-management/singlepage";
import { moduleListTool } from "../../content-management/singlepage/discovery/module-list";
import type { IContentEntitySummary, IContentModuleSummary } from "./types";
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
import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import { variants as baseArticleVariants } from "@sps/blog/models/article/sdk/model/src/lib/variants/singlepage";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("../../content-management/startup", () => ({ startup: {} }));

jest.mock("@sps/blog/models/article/sdk/model/src/lib/variants/startup", () => {
  const parent = jest.requireActual(
    "@sps/blog/models/article/sdk/model/src/lib/variants/singlepage",
  );
  return {
    ...parent,
    variants: [...parent.variants, "project-article"],
  };
});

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
      "restore",
      "destroy",
    ]);
  });

  it("describes project article variants without granting Markdown publication", async () => {
    const article = await requireContentEntityDescriptor("blog.article");
    const summary = summarizeContentEntity(article);
    expect(summary.variants).toEqual([
      ...baseArticleVariants,
      "project-article",
    ]);
    expect(privateContentArticleVariant).toBe(
      "overview-with-private-content-default",
    );
    expect(privatePublicationArticleVariant).toBe(
      "publication-with-private-content",
    );
    expect(summary.variants).toContain(privateContentArticleVariant);
    expect(summary.variants).toContain(privatePublicationArticleVariant);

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

    await expect(
      document(articleContent).blocks(source, record),
    ).resolves.toBeUndefined();
    for (const variant of [
      privateContentArticleVariant,
      privatePublicationArticleVariant,
    ]) {
      await expect(
        document(articleContent).blocks(source, { ...record, variant }),
      ).resolves.toBeUndefined();
    }

    const published = defineMarkdownModel(articleContent, {
      variants: { "project-article": { fields: { title: 2 } } },
    });
    await expect(document(published).blocks(source, record)).resolves.toEqual({
      blocks: [{ type: "heading", level: 2, text: "Project article" }],
    });
    const disabled = defineMarkdownModel(published, {
      variants: { "project-article": false },
    });
    await expect(
      document(disabled).blocks(source, record),
    ).resolves.toBeUndefined();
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

// Independently identify normal API entity entrypoints. A project can add
// entities without changing this test or a hard-coded inventory count.
function activeEntityKeys() {
  const root = path.resolve(__dirname, "../../../../libs/modules");
  const keys: string[] = [];
  for (const module of readdirSync(root, { withFileTypes: true })) {
    if (!module.isDirectory()) continue;
    for (const kind of ["models", "relations"]) {
      const directory = path.join(root, module.name, kind);
      if (!existsSync(directory)) continue;
      for (const entity of readdirSync(directory, { withFileTypes: true })) {
        if (
          entity.isDirectory() &&
          existsSync(
            path.join(
              directory,
              entity.name,
              "backend/app/api/src/lib/bootstrap.ts",
            ),
          )
        ) {
          keys.push(`${module.name}.${entity.name}`);
        }
      }
    }
  }
  return keys.sort();
}

it("discovers every active CRUD entity through the effective Startup MCP client and preserves complete detail metadata", async () => {
  const server = createMcpServer(
    composeMcpCatalog(singlepage, {
      override: [
        defineTool(
          moduleListTool.name,
          { ...moduleListTool.config, description: "Startup directory" },
          moduleListTool.handler,
        ),
      ],
    }),
  );
  const client = new Client({ name: "module-directory", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = CallToolResultSchema.parse(
      await client.callTool({ name, arguments: args }),
    );
    expect(result.isError).not.toBe(true);
    const content = result.content[0];
    if (content.type !== "text")
      throw new Error("Expected a JSON text response");
    return { text: content.text, payload: JSON.parse(content.text) };
  }
  try {
    const tools = await client.listTools();
    expect(
      tools.tools.find(({ name }) => name === "module-list")?.description,
    ).toBe("Startup directory");
    const { text, payload } = await call("module-list");
    expect(payload).toMatchObject({ ok: true, type: "module-list" });
    expect(
      Buffer.byteLength(JSON.stringify({ isError: false, text }), "utf8"),
    ).toBeLessThanOrEqual(32 * 1024);
    const resource = await client.readResource({
      uri: "singlepagestartup://modules",
    });
    const resourceContent = resource.contents[0];
    if (!("text" in resourceContent))
      throw new Error("Expected the directory text resource");
    expect(JSON.parse(resourceContent.text)).toEqual(payload);
    const entries = (payload.data.modules as IContentModuleSummary[]).flatMap(
      ({ id: module, models, relations }) => {
        const summaries = [...models, ...relations];
        expect(new Set(summaries.map(({ label }) => label)).size).toBe(
          summaries.length,
        );
        return [
          ...models.map((entity) => ({
            module,
            entity,
            kind: "model" as const,
          })),
          ...relations.map((entity) => ({
            module,
            entity,
            kind: "relation" as const,
          })),
        ];
      },
    );
    const keys = entries
      .map(({ module, entity }) => `${module}.${entity.id}`)
      .sort();
    expect(keys).toEqual(
      listContentEntityRefs()
        .map(({ key }) => key)
        .sort(),
    );
    expect(keys).toEqual(expect.arrayContaining(activeEntityKeys()));
    expect(new Set(keys).size).toBe(keys.length);
    const requiredOperations = [
      "find",
      "count",
      "get",
      "create",
      "update",
      "delete",
    ];
    expect(payload.data.additionalOperations).toEqual(["restore", "destroy"]);
    for (const { module, entity, kind } of entries) {
      expect(entity.label).toBeTruthy();
      expect(entity.operations).toEqual(requiredOperations);
      const { payload: detail } = await call(`${kind}-schema`, {
        module,
        [kind]: entity.id,
      });
      expect(detail).toMatchObject({ ok: true, type: `${kind}-schema` });
      const summary = detail.data as IContentEntitySummary;
      const descriptor = await requireContentEntityDescriptor(
        `${module}.${entity.id}`,
      );
      expect(summary).toEqual(summarizeContentEntity(descriptor));
      expect(summary.fields.some(({ name }) => name === "id")).toBe(true);
      expect(summary.operations).toEqual([
        ...requiredOperations,
        "restore",
        "destroy",
      ]);
      for (const operation of [
        "find",
        "count",
        "findById",
        "create",
        "update",
        "delete",
        "restore",
        "destroy",
      ] as const) {
        expect(typeof descriptor.api[operation]).toBe("function");
      }
    }
    const article = await call("model-schema", {
      module: "blog",
      model: "article",
    });
    expect(article.payload.data.variants).toEqual([
      ...baseArticleVariants,
      "project-article",
    ]);
    const relationId =
      "orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes";
    const compact = entries.find(
      ({ module, entity }) =>
        module === "ecommerce" && entity.id === relationId,
    );
    expect(compact?.entity.label).toBe(
      "Orders/BillingPaymentIntents/Stores/Products/Attributes",
    );
    const detailed = await call("relation-schema", {
      module: "ecommerce",
      relation: relationId,
    });
    expect(detailed.payload.data.label).toBe(
      "Orders To Billing Module Payment Intents To Stores To Products To Attributes",
    );
  } finally {
    await client.close();
    await server.close();
  }
}, 90_000);
