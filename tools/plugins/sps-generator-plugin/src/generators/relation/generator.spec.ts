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

it("generates distinct cross-module Widget fields without changing the lower owner's admin", async () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `rbac`\n2. `website-builder`\n");
  const root = path.resolve(__dirname, "../../../../../..");
  for (const module of ["rbac", "website-builder"]) {
    for (const relative of [
      "project.json",
      "backend/app/api/src/lib/apps.ts",
      "backend/app/api/src/lib/bootstrap.ts",
      "frontend/component/src/lib/admin/widget/Component.tsx",
      "models/widget/frontend/component/src/lib/singlepage/admin/form/interface.ts",
      "models/widget/frontend/component/src/lib/singlepage/admin/form/ClientComponent.tsx",
    ]) {
      const file = `libs/modules/${module}/${relative}`;
      tree.write(file, readFileSync(path.join(root, file), "utf8"));
    }
  }
  const lowerBefore = tree
    .read(
      "libs/modules/website-builder/frontend/component/src/lib/admin/widget/Component.tsx",
    )
    ?.toString();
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
  expect(
    tree
      .read(
        "libs/modules/website-builder/frontend/component/src/lib/admin/widget/Component.tsx",
      )
      ?.toString(),
  ).toBe(lowerBefore);
});
