/**
 * BDD Suite: Default relation generation.
 * Given: a cross-module Widget relation.
 * When: the standard relation is generated.
 * Then: exact references and rendered slots are retained without a second query.
 */
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { readFileSync } from "node:fs";
import path from "node:path";
import { relationGenerator } from "./generator";
import { moduleDependencyContract } from "../../utils/service-registries";

function createSpsModuleTree() {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `rbac`\n2. `website-builder`\n");
  const root = path.resolve(__dirname, "../../../../../..");
  for (const module of ["rbac", "website-builder"]) {
    for (const relative of [
      "project.json",
      "backend/app/api/src/lib/apps.ts",
      "backend/app/api/src/lib/bootstrap.ts",
      "frontend/component/src/lib/admin/widget/Component.tsx",
      "frontend/component/src/lib/admin/widget/ClientComponent.tsx",
      "models/widget/frontend/component/src/lib/singlepage/admin/form/interface.ts",
      "models/widget/frontend/component/src/lib/singlepage/admin/form/ClientComponent.tsx",
    ]) {
      const file = `libs/modules/${module}/${relative}`;
      tree.write(file, readFileSync(path.join(root, file), "utf8"));
    }
  }
  return tree;
}

it("generates distinct cross-module Widget fields without changing the lower owner's admin", async () => {
  const tree = createSpsModuleTree();
  const lowerView =
    "libs/modules/website-builder/frontend/component/src/lib/admin/widget/ClientComponent.tsx";
  const ownerView =
    "libs/modules/rbac/frontend/component/src/lib/admin/widget/ClientComponent.tsx";
  const ownerFacade =
    "libs/modules/rbac/frontend/component/src/lib/admin/widget/Component.tsx";
  const lowerBefore = tree.read(lowerView, "utf8");
  const ownerFacadeBefore = tree.read(ownerFacade, "utf8");
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await relationGenerator(tree, {
      action: "create",
      module: "rbac",
      relation_name: "probe-widgets-to-widgets",
      left_model_name: "widget",
      left_module_name: "rbac",
      right_model_name: "widget",
      right_module_name: "website-builder",
    });
  } finally {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  }
  const base = "libs/modules/rbac/relations/probe-widgets-to-widgets";
  const bootstrap = tree
    .read(`${base}/backend/app/api/src/lib/bootstrap.ts`)!
    .toString();
  expect(bootstrap).toContain("export const { bootstrap, createService }");
  expect(bootstrap).toContain("createAppBootstrap<App, Service>");
  expect(bootstrap).toContain(
    "bind<Service>(DI.IService).to(Service).inSingletonScope()",
  );
  const schema = tree
    .read(`${base}/backend/repository/database/src/lib/schema.ts`)!
    .toString();
  expect(schema).toContain("Table as WebsiteBuilderModuleWidget");
  expect(schema).toContain("websiteBuilderModuleWidgetId:");
  expect(schema.match(/widgetId:/g)).toHaveLength(1);
  expect(
    tree.read(
      `${base}/frontend/markdown/src/lib/singlepage/variants.ts`,
      "utf8",
    ),
  ).toContain("...nonPublicMarkdownRelation");
  expect(
    tree.read(`${base}/frontend/markdown/src/lib/startup/variants.ts`, "utf8"),
  ).toContain("{ variants: {} } satisfies IMarkdownRelationOverride");
  expect(tree.read(`${base}/frontend/markdown/index.ts`, "utf8")).toContain(
    "defineMarkdownRelation(singlepage, startup)",
  );
  const component = `${base}/frontend/component/src/lib/singlepage`;
  const variants = tree.read(`${component}/variants.ts`)!.toString();
  expect(variants).toContain("hidden: Hidden");
  expect(variants).toContain(
    'from "@sps/shared-frontend-components/singlepage/hidden"',
  );
  expect(tree.read(`${component}/interface.ts`)!.toString()).toMatch(
    /(?:=|\|)\s*IHiddenComponentProps\b/,
  );
  expect(tree.read(`${base}/sdk/model/src/lib/index.ts`)!.toString()).toContain(
    '["default", "hidden"] as const',
  );
  const view = tree
    .read(
      `${base}/frontend/component/src/lib/singlepage/default/Component.tsx`,
    )!
    .toString();
  expect(view).toContain('dataSource="props"');
  expect(view).toContain("{props.children}");
  expect(
    tree
      .read(
        `${base}/frontend/component/src/lib/singlepage/default/interface.ts`,
      )!
      .toString(),
  ).toContain('children?: import("react").ReactNode');
  const form = tree
    .read(
      `${base}/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent.tsx`,
    )!
    .toString();
  expect(form).toContain('formFieldName="websiteBuilderModuleWidgetId"');
  expect(tree.read(lowerView, "utf8")).toBe(lowerBefore);
  expect(tree.read(ownerFacade, "utf8")).toBe(ownerFacadeBefore);
  const ownerSource = tree.read(ownerView, "utf8");
  expect(ownerSource?.trimStart()).toMatch(/^["']use client["']/);
  expect(ownerSource).toContain("probeWidgetsToWidgets=");
  expect(ownerSource).toContain(
    'from "@sps/rbac/relations/probe-widgets-to-widgets/frontend/component"',
  );
});

it("attaches and detaches a newly generated relation in a legacy unsplit admin view", async () => {
  const tree = createSpsModuleTree();
  const ownerDirectory =
    "libs/modules/rbac/frontend/component/src/lib/admin/widget";
  const ownerView = `${ownerDirectory}/Component.tsx`;
  const clientView = `${ownerDirectory}/ClientComponent.tsx`;
  tree.write(ownerView, tree.read(clientView, "utf8")!);
  tree.delete(clientView);
  const options = {
    module: "rbac",
    relation_name: "legacy-probe-widgets-to-widgets",
    left_model_name: "widget",
    left_module_name: "rbac",
    right_model_name: "widget",
    right_module_name: "website-builder",
  } as const;
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await relationGenerator(tree, { ...options, action: "create" });
    const attached = tree.read(ownerView, "utf8");
    expect(tree.exists(clientView)).toBe(false);
    expect(attached).toContain("legacyProbeWidgetsToWidgets=");
    expect(attached).toContain(
      'from "@sps/rbac/relations/legacy-probe-widgets-to-widgets/frontend/component"',
    );
    // Existing downstream placements forwarded the render callback's runtime flag.
    // Detach must recognize both that source and the newly generated client-only slot.
    tree.write(
      ownerView,
      attached!.replace(
        /(legacyProbeWidgetsToWidgets=\{\(\{ data) \}(\) =>[\s\S]*?<LegacyProbeWidgetsToWidgets[\s\S]*?isServer=\{)false(\})/,
        "$1, isServer }$2isServer$3",
      ),
    );
    expect(tree.read(ownerView, "utf8")).toContain(
      "legacyProbeWidgetsToWidgets={({ data, isServer })",
    );
    await relationGenerator(tree, { ...options, action: "remove" });
    const detached = tree.read(ownerView, "utf8");
    expect(detached).not.toContain("legacyProbeWidgetsToWidgets=");
    expect(detached).not.toContain(
      "legacy-probe-widgets-to-widgets/frontend/component",
    );
    expect(detached).toContain("widgetsToWebsiteBuilderModuleWidgets=");
  } finally {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  }
});

it("uses the generated foreign keys and both explicit endpoints for an opted-in placement", async () => {
  const tree = createSpsModuleTree();
  const options = {
    action: "create",
    module: "rbac",
    relation_name: "widgets-to-website-builder-module-widgets",
    left_model_name: "widget",
    left_module_name: "rbac",
    right_model_name: "widget",
    right_module_name: "website-builder",
    publicMarkdown: true,
  } as const;
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await relationGenerator(tree, options);
    const id = "rbac/relations/widgets-to-website-builder-module-widgets";
    const root = `libs/modules/${id}`;
    const markdown = `${root}/frontend/markdown`;
    const startup = `${markdown}/src/lib/startup/variants.ts`;
    const registry = tree.read(
      `${markdown}/src/lib/singlepage/variants.ts`,
      "utf8",
    );
    const policy = tree.read(
      `${markdown}/src/lib/singlepage/default/index.ts`,
      "utf8",
    );
    const schema = tree.read(
      `${root}/backend/repository/database/src/lib/schema.ts`,
      "utf8",
    );
    expect(registry).toContain(
      `import { variants } from "@sps/${id}/sdk/model";`,
    );
    expect(registry).toContain(`import { api } from "@sps/${id}/sdk/server";`);
    expect(registry).toContain(
      "inheritMarkdownVariants(variants, defaultPolicy)",
    );
    expect(registry).toContain(
      "renderers: { default: renderDefault, hidden: renderHidden }",
    );
    expect(
      tree.read(`${markdown}/src/lib/singlepage/hidden/Markdown.ts`, "utf8"),
    ).toContain("renderMarkdownHidden as render");
    expect(policy).toContain('parent: "rbac/models/widget"');
    expect(policy).toContain('source: "website-builder/models/widget"');
    expect(policy).toContain('parentKey: "widgetId"');
    expect(policy).toContain('childKey: "websiteBuilderModuleWidgetId"');
    expect(tree.read(startup, "utf8")).toContain(
      "{ variants: {} } satisfies IMarkdownRelationOverride",
    );
    expect(schema).toContain("widgetId:");
    expect(schema).toContain("websiteBuilderModuleWidgetId:");
    const manifest = "libs/modules/rbac/backend/app/api/src/lib/content.ts";
    expect(tree.read(manifest, "utf8")).toContain(
      `@sps/${id}/frontend/markdown"`,
    );

    const customStartup =
      "export const content = { variants: { default: false } };\n";
    tree.write(startup, customStartup);
    await relationGenerator(tree, options);
    expect(tree.read(startup, "utf8")).toBe(customStartup);

    await relationGenerator(tree, { ...options, action: "remove" });
    expect(tree.exists(markdown)).toBe(false);
    expect(tree.read(manifest, "utf8")).not.toContain(id);
  } finally {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  }
});
