/**
 * BDD Suite: model generator output.
 *
 * Given: an existing ecommerce module shell is available in an in-memory Nx tree.
 * When: the model generator creates a default model.
 * Then: generated files match current SPS backend layering and frontend variants.
 */

import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { Tree } from "@nx/devkit";
import { modelGenerator } from "./generator";
import { moduleDependencyContract } from "../../utils/service-registries";

describe("GIVEN: an SPS module tree exists", () => {
  const previousNxDryRun = process.env.NX_DRY_RUN;

  beforeEach(() => {
    process.env.NX_DRY_RUN = "true";
  });

  afterEach(() => {
    if (previousNxDryRun === undefined) {
      delete process.env.NX_DRY_RUN;
      return;
    }

    process.env.NX_DRY_RUN = previousNxDryRun;
  });

  /**
   * BDD Scenario: default model output follows current SPS conventions.
   *
   * Given: module backend/frontend attachment files and repository targets exist.
   * When: the model generator creates a new model.
   * Then: backend API files use startup/singlepage layering and admin-v2 variants are registered.
   */
  it("WHEN: generating a default model THEN: output matches current model conventions", async () => {
    const tree = createSpsModuleTree();

    await modelGenerator(tree, {
      action: "create",
      module: "ecommerce",
      name: "codex-probe",
    });

    const bootstrap = readTreeFile(
      tree,
      "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/bootstrap.ts",
    );
    expect(bootstrap).toContain("export const { bootstrap, createService }");
    expect(bootstrap).toContain("export const serviceBootstrap");
    expect(bootstrap).toContain("createAppBootstrap<App, Service>");
    expect(bootstrap).toContain(
      "bind<Service>(DI.IService).to(Service).inSingletonScope()",
    );

    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/controller/index.ts",
      ),
    ).toContain('export { Controller } from "./startup";');
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/controller/startup/index.ts",
      ),
    ).toContain("extends ParentController");
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/controller/singlepage/index.ts",
      ),
    ).toContain("extends RESTController");
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/service/index.ts",
      ),
    ).toContain('export { Service } from "./startup";');
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/service/startup/index.ts",
      ),
    ).toContain("extends ParentService");
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/backend/app/api/src/lib/service/singlepage/index.ts",
      ),
    ).toContain("extends CRUDService");

    const variants = readTreeFile(
      tree,
      "libs/modules/ecommerce/models/codex-probe/frontend/component/src/lib/singlepage/variants.ts",
    );
    const componentInterface = readTreeFile(
      tree,
      "libs/modules/ecommerce/models/codex-probe/frontend/component/src/lib/singlepage/interface.ts",
    );

    expect(variants).toContain('"admin-v2-table-row"');
    expect(variants).toContain('"admin-v2-table"');
    expect(variants).toContain('"admin-v2-select-input"');
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/frontend/component/src/lib/singlepage/admin-v2/select-input/client.tsx",
      ),
    ).toContain('"@sps/ecommerce/models/codex-probe/sdk/client"');
    const component =
      "libs/modules/ecommerce/models/codex-probe/frontend/component";
    expect(tree.exists(`${component}/admin-v2-select-input.ts`)).toBe(true);
    expect(
      tree.exists(`${component}/src/lib/startup/admin-v2/select-input`),
    ).toBe(false);
    expect(variants).toContain('"admin-v2-form"');
    expect(variants).toContain('"admin-v2-card"');
    expect(variants).toContain('"admin-v2-sidebar-item"');
    expect(variants).toContain("hidden: Hidden");
    expect(variants).toContain(
      'from "@sps/shared-frontend-components/singlepage/hidden"',
    );
    expect(componentInterface).toContain("IAdminV2TableRowComponentProps");
    expect(componentInterface).toContain("IAdminV2SidebarItemComponentProps");
    expect(componentInterface).toMatch(/(?:=|\|)\s*IHiddenComponentProps\b/);
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/sdk/model/src/lib/variants/singlepage.ts",
      ),
    ).toContain('["default", "hidden"] as const');
    expect(
      readTreeFile(
        tree,
        "libs/modules/ecommerce/models/codex-probe/frontend/markdown/src/lib/singlepage/variants.ts",
      ),
    ).toContain("...nonPublicMarkdownModel");
    const markdown =
      "libs/modules/ecommerce/models/codex-probe/frontend/markdown";
    expect(
      readTreeFile(tree, `${markdown}/src/lib/startup/variants.ts`),
    ).toContain("{ variants: {} } satisfies IMarkdownModelOverride");
    expect(readTreeFile(tree, `${markdown}/index.ts`)).toContain(
      "defineMarkdownModel(singlepage, startup)",
    );
  });

  it("uses the model's persisted variants and slug on opt-in and preserves a downstream policy", async () => {
    const tree = createSpsModuleTree();
    const options = {
      action: "create",
      module: "ecommerce",
      name: "catalog-section",
      publicMarkdown: true,
    } as const;
    await modelGenerator(tree, options);

    const root = "libs/modules/ecommerce/models/catalog-section";
    const markdown = `${root}/frontend/markdown`;
    const base = `${markdown}/src/lib/singlepage/variants.ts`;
    const startup = `${markdown}/src/lib/startup/variants.ts`;
    const registry = readTreeFile(tree, base);
    const policy = readTreeFile(
      tree,
      `${markdown}/src/lib/singlepage/default/index.ts`,
    );
    expect(registry).toContain(
      'import { api } from "@sps/ecommerce/models/catalog-section/sdk/server";',
    );
    expect(registry).toContain(
      'import { variants } from "@sps/ecommerce/models/catalog-section/sdk/model/src/lib/variants/singlepage";',
    );
    expect(registry).toContain(
      "inheritMarkdownVariants(variants, defaultPolicy)",
    );
    expect(registry).toContain(
      "renderers: { default: renderDefault, hidden: renderHidden }",
    );
    expect(
      readTreeFile(tree, `${markdown}/src/lib/singlepage/default/Markdown.ts`),
    ).toContain("renderMarkdownDefault as render");
    expect(policy).toContain('fields: { title: 3, titleField: "slug" }');
    expect(policy).not.toContain("adminTitle");
    expect(readTreeFile(tree, startup)).toContain(
      "{ variants: {} } satisfies IMarkdownModelOverride",
    );
    expect(
      readTreeFile(
        tree,
        `${root}/backend/repository/database/src/lib/fields/singlepage.ts`,
      ),
    ).toContain("slug: pgCore");
    const manifest =
      "libs/modules/ecommerce/backend/app/api/src/lib/content.ts";
    expect(readTreeFile(tree, manifest)).toContain(
      '@sps/ecommerce/models/catalog-section/frontend/markdown"',
    );

    const custom = registry.replace(
      "  api,",
      "  api,\n  requireExactRead: true,",
    );
    const customStartup =
      "export const content = { variants: { default: false } };\n";
    tree.write(base, custom);
    tree.write(startup, customStartup);
    await modelGenerator(tree, options);
    expect(readTreeFile(tree, base)).toBe(custom);
    expect(readTreeFile(tree, startup)).toBe(customStartup);

    await modelGenerator(tree, { ...options, action: "remove" });
    expect(tree.exists(markdown)).toBe(false);
    expect(readTreeFile(tree, manifest)).not.toContain("catalog-section");

    await modelGenerator(tree, { ...options, publicMarkdown: false });
    expect(readTreeFile(tree, base)).toContain("...nonPublicMarkdownModel");
    expect(readTreeFile(tree, startup)).toContain(
      "{ variants: {} } satisfies IMarkdownModelOverride",
    );

    // An older downstream model still exports its list from the SDK Model index.
    const sdk = `${root}/sdk/model/src/lib`;
    const legacy = readTreeFile(tree, `${sdk}/index.ts`).replace(
      'export * from "./variants";',
      'export const variants = ["default", "hidden", "project-card"] as const;',
    );
    tree.write(`${sdk}/index.ts`, legacy);
    tree.delete(`${sdk}/variants`);
    await modelGenerator(tree, { ...options, publicMarkdown: false });
    expect(readTreeFile(tree, `${sdk}/index.ts`)).toBe(legacy);
    expect(tree.exists(`${sdk}/variants`)).toBe(false);
    expect(
      tree.exists(`${markdown}/src/lib/singlepage/project-card/Markdown.ts`),
    ).toBe(true);

    const before = tree.listChanges();
    await modelGenerator(tree, { ...options, publicMarkdown: false });
    expect(tree.listChanges()).toEqual(before);
  });
});

function createSpsModuleTree() {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `ecommerce`\n");
  tree.write("libs/modules/ecommerce/backend/app/api/src/lib/bootstrap.ts", "");

  tree.write(
    "libs/modules/ecommerce/project.json",
    JSON.stringify({
      name: "@sps/ecommerce",
      targets: {
        "models:repository-generate": {
          options: {
            commands: [],
          },
        },
        "models:repository-migrate": {
          options: {
            commands: [],
          },
        },
      },
    }),
  );
  tree.write(
    "libs/modules/ecommerce/backend/app/api/src/lib/apps.ts",
    'import { DefaultApp } from "@sps/shared-backend-api";\n\nexport class Apps {\n  apps: { type: "model" | "relation"; route: string; app: DefaultApp<any> }[] = [];\n\n  bindApps() {}\n}\n',
  );
  tree.write(
    "libs/modules/ecommerce/frontend/component/src/lib/admin/Component.tsx",
    'import { IComponentProps } from "./interface";\n\nexport function Component(props: IComponentProps) {\n  const models = [];\n  return null;\n}\n',
  );

  return tree;
}

function readTreeFile(tree: Tree, path: string) {
  return tree.read(path)?.toString("utf8") ?? "";
}
