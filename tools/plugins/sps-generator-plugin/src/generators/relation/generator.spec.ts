/**
 * BDD Suite: Default relation generation.
 * Given: a cross-module Widget relation.
 * When: the standard relation is generated.
 * Then: exact references and rendered slots are retained without a second query.
 */
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import type { Tree } from "@nx/devkit";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { relationGenerator } from "./generator";
import { modelGenerator } from "../model/generator";
import { moduleGenerator } from "../module/generator";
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
  const lowerBefore = tree
    .read(
      "libs/modules/website-builder/frontend/component/src/lib/admin/widget/Component.tsx",
    )
    ?.toString();
  const options = {
    action: "create",
    module: "rbac",
    relation_name: "probe-widgets-to-widgets",
    left_model_name: "widget",
    left_module_name: "rbac",
    right_model_name: "widget",
    right_module_name: "website-builder",
  } as const;
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await relationGenerator(tree, options);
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
    .read(`${base}/backend/repository/database/src/lib/fields/singlepage.ts`)!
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
  expect(tree.children(`${base}/frontend/component`).sort()).toEqual([
    "index.ts",
    "src",
  ]);
  expect(tree.isFile(`${component}/admin-v2/select-input/client.tsx`)).toBe(
    true,
  );
  expect(
    tree.children(`${base}/frontend/component/src/lib/startup`).sort(),
  ).toEqual(["interface.ts", "variants.ts"]);
  expect(variants).toContain("hidden: Hidden");
  expect(variants).toContain(
    'from "@sps/shared-frontend-components/singlepage/hidden"',
  );
  expect(tree.read(`${component}/interface.ts`)!.toString()).toMatch(
    /(?:=|\|)\s*IHiddenComponentProps\b/,
  );
  expect(
    tree.read(`${base}/sdk/model/src/lib/variants/singlepage.ts`, "utf8"),
  ).toContain('["default", "hidden"] as const');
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

  const sdk = `${base}/sdk/model/src/lib`;
  const legacy = read(tree, `${sdk}/index.ts`).replace(
    'export * from "./variants";',
    'export const variants = ["default", "hidden", "project-card"] as const;',
  );
  tree.write(`${sdk}/index.ts`, legacy);
  tree.delete(`${sdk}/variants`);
  process.env.NX_DRY_RUN = "true";
  try {
    await relationGenerator(tree, options);
    expect(read(tree, `${sdk}/index.ts`)).toBe(legacy);
    expect(tree.exists(`${sdk}/variants`)).toBe(false);
    expect(
      tree.exists(
        `${base}/frontend/markdown/src/lib/singlepage/project-card/Markdown.ts`,
      ),
    ).toBe(true);

    const before = tree.listChanges();
    await relationGenerator(tree, options);
    expect(tree.listChanges()).toEqual(before);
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
      `${root}/backend/repository/database/src/lib/fields/singlepage.ts`,
      "utf8",
    );
    expect(registry).toContain(
      `import { variants } from "@sps/${id}/sdk/model/src/lib/variants/singlepage";`,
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

it("disambiguates new physical foreign keys and preserves an existing manually named self-relation", async () => {
  const tree = createSpsModuleTree();
  const options = {
    action: "create",
    module: "rbac",
    relation_name: "inputs-to-inputs",
    left_model_name: "input",
    left_module_name: "rbac",
    right_model_name: "int",
    right_module_name: "rbac",
  } as const;
  const self = { ...options, right_model_name: "input" };
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await expect(
      relationGenerator(createSpsModuleTree(), self),
    ).rejects.toThrow("needs distinct endpoint field names");
    await relationGenerator(tree, options);
    const database =
      "libs/modules/rbac/relations/inputs-to-inputs/backend/repository/database/src/lib";
    const fields = `${database}/fields/singlepage.ts`;
    const generated = read(tree, fields);
    expect(generated).toContain('.uuid("input_id")');
    expect(generated).toContain('.uuid("int_id")');
    const existing = generated
      .replace("Table as Int", "Table as RelatedInput")
      .replace("/models/int/backend", "/models/input/backend")
      .replace("intId:", "relatedInputId:")
      .replace('.uuid("int_id")', '.uuid("related_input_id")')
      .replace("Int.id", "RelatedInput.id");
    tree.write(fields, existing);
    const history = `${database}/migrations/0000_original.sql`;
    tree.write(history, "-- Existing migration history\n");

    await relationGenerator(tree, self);
    expect(read(tree, fields)).toBe(existing);
    expect(read(tree, history)).toBe("-- Existing migration history\n");
  } finally {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  }
});

it("preserves public imports and typed project extensions across the legacy upgrade and repeated generation", async () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write("tsconfig.base.json", readFileSync("tsconfig.base.json"));
  tree.write(
    "apps/api/app.ts",
    "export const app = {};\nconst apiModules = {};\n",
  );
  tree.write(moduleDependencyContract, "1. `owner`\n2. `catalog`\n");
  const previous = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    for (const module of ["owner", "catalog"]) {
      await moduleGenerator(tree, { module, action: "create" });
    }
    const modelOptions = {
      module: "owner",
      name: "widget",
      action: "create",
      publicMarkdown: true,
    } as const;
    await modelGenerator(tree, modelOptions);
    await modelGenerator(tree, { ...modelOptions, module: "catalog" });

    const relationOptions = {
      module: "owner",
      action: "create",
      relation_name: "widgets-to-catalog-module-widgets",
      left_model_name: "widget",
      left_module_name: "owner",
      right_model_name: "widget",
      right_module_name: "catalog",
      publicMarkdown: true,
    } as const;
    await relationGenerator(tree, relationOptions);
    const entities = [
      "libs/modules/owner/models/widget",
      "libs/modules/owner/relations/widgets-to-catalog-module-widgets",
    ];
    const neutral = tree.listChanges();
    // A project may have kept only its client SDK. Regenerate the missing
    // server binding while retaining the existing client SDK.
    for (const entity of entities) tree.delete(`${entity}/sdk/server`);
    await modelGenerator(tree, modelOptions);
    await relationGenerator(tree, relationOptions);
    expect(tree.listChanges()).toEqual(neutral);

    const overrides = entities.flatMap((entity) =>
      customizeStartup(tree, entity),
    );
    const schemas = entities.map((entity) =>
      read(tree, `${entity}/backend/repository/database/src/lib/schema.ts`),
    );
    const migrate = entities.map((entity) => legacyLayout(tree, entity));

    const entry = "generated-sdk-consumer.ts";
    tree.write(
      entry,
      `
      import { factory as clientFactory } from "@sps/shared-frontend-client-api";
      import { factory as serverFactory } from "@sps/shared-frontend-server-api";
      import { api as widgetClientApi, Provider, queryClient } from "@sps/owner/models/widget/sdk/client";
      import { api as widgetServerApi } from "@sps/owner/models/widget/sdk/server";
      import { variants as widgetVariants, type IModel as Widget, type IInsertSchema as WidgetInsert } from "@sps/owner/models/widget/sdk/model";
      import type { ISelectSchema as WidgetSelect } from "@sps/owner/models/widget/backend/repository/database";
      // @ts-expect-error a model without a populate operation exports only its record type
      import type { IModelPopulate as WidgetPopulate } from "@sps/owner/models/widget/sdk/model";
      import { Service as WidgetService } from "@sps/owner/models/widget/backend/app/api/src/lib/service";
      import { Controller as WidgetController } from "@sps/owner/models/widget/backend/app/api/src/lib/controller";
      import { content as widgetMarkdown } from "@sps/owner/models/widget/frontend/markdown";
      import { variants as widgetsToCatalogModuleWidgetsVariants, type IModel as WidgetsToCatalogModuleWidgets, type IInsertSchema as WidgetsToCatalogModuleWidgetsInsert } from "@sps/owner/relations/widgets-to-catalog-module-widgets/sdk/model";
      import type { ISelectSchema as WidgetsToCatalogModuleWidgetsSelect } from "@sps/owner/relations/widgets-to-catalog-module-widgets/backend/repository/database";
      // @ts-expect-error a relation without a populate operation exports only its record type
      import type { IModelPopulate as WidgetsToCatalogModuleWidgetsPopulate } from "@sps/owner/relations/widgets-to-catalog-module-widgets/sdk/model";
      import { api as widgetsToCatalogModuleWidgetsClientApi } from "@sps/owner/relations/widgets-to-catalog-module-widgets/sdk/client";
      import { api as widgetsToCatalogModuleWidgetsServerApi } from "@sps/owner/relations/widgets-to-catalog-module-widgets/sdk/server";
      import { Service as WidgetsToCatalogModuleWidgetsService } from "@sps/owner/relations/widgets-to-catalog-module-widgets/backend/app/api/src/lib/service";
      import { Controller as WidgetsToCatalogModuleWidgetsController } from "@sps/owner/relations/widgets-to-catalog-module-widgets/backend/app/api/src/lib/controller";
      import { content as widgetsToCatalogModuleWidgetsMarkdown } from "@sps/owner/relations/widgets-to-catalog-module-widgets/frontend/markdown";

      type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends
        (<T>() => T extends B ? 1 : 2) ? true : false;
      type Assert<T extends true> = T;
      type SavedVariants = readonly ["default", "hidden", "project-card"];
      type WidgetVariants = Assert<Equal<typeof widgetVariants, SavedVariants>>;
      type RelationVariants = Assert<Equal<typeof widgetsToCatalogModuleWidgetsVariants, SavedVariants>>;
      type WidgetPersistedFields = Assert<Equal<Widget, WidgetSelect>>;
      type RelationPersistedFields = Assert<Equal<WidgetsToCatalogModuleWidgets, WidgetsToCatalogModuleWidgetsSelect>>;
      type WidgetDeletion = Assert<Equal<Widget["deletedAt"], Date | null | undefined>>;
      type PlacementDeletion = Assert<Equal<WidgetsToCatalogModuleWidgets["deletedAt"], Date | null | undefined>>;
      type WidgetDeletionIsReadOnly = Assert<Equal<Extract<keyof WidgetInsert, "deletedAt">, never>>;
      type PlacementDeletionIsReadOnly = Assert<Equal<Extract<keyof WidgetsToCatalogModuleWidgetsInsert, "deletedAt">, never>>;
      type WidgetField = Assert<Equal<Widget["projectLabel"], string>>;
      type WidgetNullableField = Assert<Equal<Widget["projectNote"], string | null>>;
      type RelationNullableField = Assert<Equal<WidgetsToCatalogModuleWidgets["projectNote"], string | null>>;
      type WidgetNullableInsertField = Assert<Equal<WidgetInsert["projectNote"], string | null | undefined>>;
      type RelationNullableInsertField = Assert<Equal<WidgetsToCatalogModuleWidgetsInsert["projectNote"], string | null | undefined>>;
      type RelationField = Assert<Equal<WidgetsToCatalogModuleWidgets["projectLabel"], string>>;
      type WidgetInsertField = Assert<Equal<WidgetInsert["projectLabel"], string | undefined>>;
      type RelationInsertField = Assert<Equal<WidgetsToCatalogModuleWidgetsInsert["projectLabel"], string | undefined>>;
      type LeftEndpoint = Assert<Equal<WidgetsToCatalogModuleWidgets["widgetId"], string>>;
      type RightEndpoint = Assert<Equal<WidgetsToCatalogModuleWidgets["catalogModuleWidgetId"], string>>;
      const placement: WidgetsToCatalogModuleWidgetsInsert = {
        widgetId: "left",
        catalogModuleWidgetId: "right",
        projectLabel: "custom",
      };
      type WidgetServerResult = Assert<Equal<Awaited<ReturnType<typeof widgetServerApi.findById>>, Widget | undefined>>;
      type WidgetClientResult = Assert<Equal<ReturnType<typeof widgetClientApi.findById>["data"], Widget | undefined>>;
      type RelationServerResult = Assert<Equal<Awaited<ReturnType<typeof widgetsToCatalogModuleWidgetsServerApi.findById>>, WidgetsToCatalogModuleWidgets | undefined>>;
      type RelationClientResult = Assert<Equal<ReturnType<typeof widgetsToCatalogModuleWidgetsClientApi.findById>["data"], WidgetsToCatalogModuleWidgets | undefined>>;
      const widgetClientCrud: ReturnType<typeof clientFactory<Widget>> = widgetClientApi;
      const widgetServerCrud: ReturnType<typeof serverFactory<Widget>> = widgetServerApi;
      const relationClientCrud: ReturnType<typeof clientFactory<WidgetsToCatalogModuleWidgets>> = widgetsToCatalogModuleWidgetsClientApi;
      const relationServerCrud: ReturnType<typeof serverFactory<WidgetsToCatalogModuleWidgets>> = widgetsToCatalogModuleWidgetsServerApi;
      const version = { id: "fixture", deletedAt: "2026-03-01T04:05:06.789Z" };
      async function recoverGeneratedEntities(model: WidgetService, relation: WidgetsToCatalogModuleWidgetsService) {
        const widget = await widgetServerApi.restore(version);
        const link = await widgetsToCatalogModuleWidgetsServerApi.restore(version);
        const bookLabel: string | undefined = widget?.projectLabel;
        const linkLabel: string | undefined = link?.projectLabel;
        await model.delete({id: version.id});
        await relation.delete({id: version.id});
        await model.restore(version);
        await relation.restore(version);
        await relation.destroy({...version, confirm: true});
        await model.destroy({...version, confirm: true});
        await widgetsToCatalogModuleWidgetsServerApi.destroy({...version, confirm: true});
        await widgetServerApi.destroy({...version, confirm: true});
        // @ts-expect-error deletion version is required to restore
        await widgetServerApi.restore({id: version.id});
        // @ts-expect-error a permanent removal must be confirmed
        await widgetsToCatalogModuleWidgetsServerApi.destroy(version);
      }
      type ProjectLabel = { value: number; source: "startup" };
      type WidgetClientMethod = Assert<Equal<ReturnType<typeof widgetClientApi.projectLabel>, ProjectLabel>>;
      type WidgetServerMethod = Assert<Equal<ReturnType<typeof widgetServerApi.projectLabel>, ProjectLabel>>;
      type RelationClientMethod = Assert<Equal<ReturnType<typeof widgetsToCatalogModuleWidgetsClientApi.projectLabel>, ProjectLabel>>;
      type RelationServerMethod = Assert<Equal<ReturnType<typeof widgetsToCatalogModuleWidgetsServerApi.projectLabel>, ProjectLabel>>;
      type WidgetBackendMethod = Assert<Equal<ReturnType<WidgetService["projectLabel"]>, ProjectLabel>>;
      type WidgetControllerMethod = Assert<Equal<ReturnType<WidgetController["projectLabel"]>, ProjectLabel>>;
      type RelationBackendMethod = Assert<Equal<ReturnType<WidgetsToCatalogModuleWidgetsService["projectLabel"]>, ProjectLabel>>;
      type RelationControllerMethod = Assert<Equal<ReturnType<WidgetsToCatalogModuleWidgetsController["projectLabel"]>, ProjectLabel>>;
      // @ts-expect-error a Startup SDK method requires a number
      widgetsToCatalogModuleWidgetsServerApi.projectLabel("42");
    `,
    );
    // The consumer compiled against a downstream project with flat roots.
    expect(compile(tree, entry)).toBe("");

    // Apply the documented port of owned code into each Startup layer.
    for (const apply of migrate) apply();
    expect(compile(tree, entry)).toBe("");
    await modelGenerator(tree, modelOptions);
    await relationGenerator(tree, relationOptions);
    for (const [file, contents] of overrides) {
      expect(read(tree, file)).toBe(contents);
    }
    for (const [index, entity] of entities.entries()) {
      expect(
        read(tree, `${entity}/backend/repository/database/src/lib/schema.ts`),
      ).toBe(schemas[index]);
      expect(
        tree.exists(
          `${entity}/frontend/markdown/src/lib/singlepage/project-card`,
        ),
      ).toBe(false);
      expect(
        read(
          tree,
          `${entity}/frontend/markdown/src/lib/singlepage/variants.ts`,
        ),
      ).toContain("/sdk/model/src/lib/variants/singlepage");
    }
    expect(compile(tree, entry)).toBe("");

    const before = tree.listChanges();
    await modelGenerator(tree, modelOptions);
    await relationGenerator(tree, relationOptions);
    expect(tree.listChanges()).toEqual(before);
  } finally {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  }
}, 60_000);

it("exports every installed model and relation as its effective persisted schema", () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write("tsconfig.base.json", readFileSync("tsconfig.base.json"));
  const modules = "libs/modules";
  const entities = readdirSync(modules, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name: module }) =>
      ["models", "relations"].flatMap((kind) => {
        const directory = `${modules}/${module}/${kind}`;
        if (!existsSync(directory)) {
          return [];
        }
        return readdirSync(directory, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map(({ name }) => ({ module, kind, name }))
          .filter(({ module, kind, name }) =>
            existsSync(
              `${modules}/${module}/${kind}/${name}/sdk/model/index.ts`,
            ),
          );
      }),
    );
  expect(entities.length).toBeGreaterThan(0);
  const imports = entities.map(({ module, kind, name }, index) => {
    const entity = `@sps/${module}/${kind}/${name}`;
    return `
      import type { IModel as Model${index} } from "${entity}/sdk/model";
      import type { ISelectSchema as Row${index}, IInsertSchema as Write${index} } from "${entity}/backend/repository/database";
      type Exact${index} = Assert<Equal<Model${index}, Row${index}>>;
      type DeletedAt${index} = Assert<Equal<Model${index}["deletedAt"], Date | null | undefined>>;
      type ReadOnly${index} = Assert<Equal<Extract<keyof Write${index}, "deletedAt">, never>>;
    `;
  });
  const entry = "installed-sdk-consumer.ts";
  tree.write(
    entry,
    `
    type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends
      (<T>() => T extends B ? 1 : 2) ? true : false;
    type Assert<T extends true> = T;
    ${imports.join("\n")}
    import type { IModel as ITransaction, IModelPopulate as ITransactionPopulate } from "@sps/billing/models/transaction/sdk/model";
    import type { IModel as IWallet, IModelPopulate as IWalletPopulate } from "@sps/billing/models/wallet/sdk/model";
    type TransactionBase = Assert<Equal<Pick<ITransactionPopulate, keyof ITransaction>, ITransaction>>;
    type WalletBase = Assert<Equal<Pick<IWalletPopulate, keyof IWallet>, IWallet>>;
  `,
  );
  expect(
    compile(tree, entry, (program) => {
      const checker = program.getTypeChecker();
      for (const { module, kind, name } of entities) {
        const entity = `${modules}/${module}/${kind}/${name}/sdk/model/index.ts`;
        const source = program.getSourceFile(
          path.resolve(process.cwd(), entity),
        );
        if (!source) {
          throw new Error(`Missing SDK model in compiler: ${entity}`);
        }
        const symbol = checker.getSymbolAtLocation(source);
        if (!symbol) {
          throw new Error(`Missing module symbol: ${entity}`);
        }
        const exports = checker.getExportsOfModule(symbol);
        const populated = exports.find(({ name }) => name === "IModelPopulate");
        if (!populated) {
          continue;
        }
        const model = exports.find(({ name }) => name === "IModel");
        if (!model) {
          throw new Error(`Missing record type: ${entity}`);
        }
        const declaredType = (symbol: ts.Symbol) =>
          checker.getDeclaredTypeOfSymbol(
            symbol.flags & ts.SymbolFlags.Alias
              ? checker.getAliasedSymbol(symbol)
              : symbol,
          );
        const recordType = declaredType(model);
        const populatedType = declaredType(populated);
        expect(checker.isTypeAssignableTo(populatedType, recordType)).toBe(
          true,
        );
        for (const field of checker.getPropertiesOfType(recordType)) {
          const populatedField = checker.getPropertyOfType(
            populatedType,
            field.name,
          );
          if (!populatedField) {
            throw new Error(
              `Missing populated record field: ${entity}:${field.name}`,
            );
          }
          const base = checker.getTypeOfSymbolAtLocation(field, source);
          const actual = checker.getTypeOfSymbolAtLocation(
            populatedField,
            source,
          );
          const exact =
            checker.isTypeAssignableTo(base, actual) &&
            checker.isTypeAssignableTo(actual, base);
          if (!exact) {
            throw new Error(
              `Changed populated record field type: ${entity}:${field.name}`,
            );
          }
        }
      }
    }),
  ).toBe("");
}, 60_000);

function read(tree: Tree, file: string) {
  const source = tree.read(file, "utf8");
  if (source === null) {
    throw new Error(`Missing generated file ${file}`);
  }
  return source;
}

const projectMethod =
  'projectLabel(value: number) { return { value, source: "startup" as const }; }';

function customizeStartup(tree: Tree, entity: string) {
  const overrides = new Map<string, string>([
    [
      "sdk/model/src/lib/variants/startup.ts",
      [
        'import { variants as parentVariants } from "./singlepage";',
        'export const variants = [...parentVariants, "project-card"] as const;',
        "",
      ].join("\n"),
    ],
    [
      "backend/repository/database/src/lib/fields/startup.ts",
      [
        'import { text } from "drizzle-orm/pg-core";',
        'import { fields as parentFields } from "./singlepage";',
        "export const fields = {",
        "  ...parentFields,",
        '  projectLabel: text("project_label").notNull().default("startup"),',
        '  projectNote: text("project_note"),',
        "};",
        "",
      ].join("\n"),
    ],
    [
      "frontend/markdown/src/lib/startup/project-card/Markdown.ts",
      [
        'import type { IContentRenderer } from "@sps/shared-frontend-api";',
        "export const render: IContentRenderer = ({ blocks }) => blocks;",
        "",
      ].join("\n"),
    ],
    [
      "frontend/markdown/src/lib/startup/project-card/index.ts",
      'export { render } from "./Markdown";\n',
    ],
    [
      "frontend/markdown/src/lib/startup/variants.ts",
      [
        'import { render as renderProjectCard } from "./project-card";',
        'import { policy } from "../singlepage/default";',
        "export const content = {",
        '  variants: { default: false as const, "project-card": policy },',
        '  renderers: { "project-card": renderProjectCard },',
        "};",
        "",
      ].join("\n"),
    ],
    [
      "frontend/component/src/lib/startup/project-card/interface.ts",
      'export interface IComponentProps { variant: "project-card"; }\n',
    ],
    [
      "frontend/component/src/lib/startup/project-card/Component.tsx",
      [
        'import { IComponentProps } from "./interface";',
        "export function Component(props: IComponentProps) {",
        "  return <p>{props.variant}</p>;",
        "}",
        "",
      ].join("\n"),
    ],
    [
      "frontend/component/src/lib/startup/project-card/index.tsx",
      'export { Component } from "./Component";\n',
    ],
    [
      "frontend/component/src/lib/startup/variants.ts",
      [
        'import { Component as ProjectCard } from "./project-card";',
        'export const variants = { "project-card": ProjectCard };',
        "",
      ].join("\n"),
    ],
    [
      "frontend/component/src/lib/startup/interface.ts",
      'export type { IComponentProps } from "./project-card/interface";\n',
    ],
  ]);
  for (const sdk of ["client", "server"]) {
    const file = `sdk/${sdk}/src/lib/startup/index.ts`;
    overrides.set(
      file,
      read(tree, `${entity}/${file}`).replace(
        /\.\.\.parentApi,?/,
        `...parentApi,\n  ${projectMethod},`,
      ),
    );
  }
  const service = "backend/app/api/src/lib/service/startup/index.ts";
  overrides.set(
    service,
    read(tree, `${entity}/${service}`).replace(
      "extends ParentService {}",
      `extends ParentService {\n  ${projectMethod}\n}`,
    ),
  );
  const controller = "backend/app/api/src/lib/controller/startup/index.ts";
  overrides.set(
    controller,
    read(tree, `${entity}/${controller}`).replace(
      /\n}\s*$/,
      `\n  ${projectMethod}\n}\n`,
    ),
  );
  return Array.from(overrides, ([file, contents]) => {
    const path = `${entity}/${file}`;
    tree.write(path, contents);
    return [path, contents] as const;
  });
}

// Build the old layout from the same fixture implementation and customization.
// The saved layered files represent the documented manual port, not a generator
// migration. The old public Markdown list import is refreshed by the generator.
function legacyLayout(tree: Tree, entity: string) {
  const layeredFiles = new Map<string, string>();
  const remember = (file: string) => {
    layeredFiles.set(file, read(tree, file));
  };
  function rememberDirectory(directory: string) {
    for (const child of tree.children(directory)) {
      const file = `${directory}/${child}`;
      if (tree.isFile(file)) remember(file);
      else rememberDirectory(file);
    }
  }
  function flatten(
    directory: string,
    publicEntry: string,
    implementation: string,
  ) {
    rememberDirectory(directory);
    tree.delete(directory);
    tree.write(publicEntry, implementation);
  }

  const controller = `${entity}/backend/app/api/src/lib/controller`;
  flatten(
    controller,
    `${controller}.ts`,
    read(tree, `${controller}/singlepage/index.ts`).replace(
      /\{\}\s*$/,
      `{\n  ${projectMethod}\n}\n`,
    ),
  );
  const sdkModel = `${entity}/sdk/model/src/lib`;
  const sdkIndex = `${sdkModel}/index.ts`;
  remember(sdkIndex);
  flatten(
    `${sdkModel}/variants`,
    sdkIndex,
    read(tree, sdkIndex).replace(
      'export * from "./variants";',
      'export const variants = ["default", "hidden", "project-card"] as const;',
    ),
  );
  for (const kind of ["client", "server"]) {
    const sdk = `${entity}/sdk/${kind}`;
    remember(`${sdk}/index.ts`);
    const base = read(tree, `${sdk}/src/lib/singlepage/index.ts`).replace(
      "export const api = factory",
      "const parentApi = factory",
    );
    flatten(
      `${sdk}/src`,
      `${sdk}/index.ts`,
      base + `\nexport const api = { ...parentApi, ${projectMethod} };\n`,
    );
  }

  if (entity.includes("/relations/")) {
    const lib = `${entity}/backend/repository/database/src/lib`;
    const schema = `${lib}/schema.ts`;
    remember(schema);
    const [imports, columns] = read(tree, `${lib}/fields/singlepage.ts`).split(
      "export const fields = {",
    );
    const inline =
      imports +
      read(tree, schema)
        .slice(read(tree, schema).indexOf("export const moduleName"))
        .replace(
          "  ...fields,",
          columns.trimEnd().replace(/};$/, "").trimEnd() +
            '\n  projectLabel: pgCore.text("project_label").notNull().default("startup"),\n  projectNote: pgCore.text("project_note"),',
        );
    flatten(`${lib}/fields`, schema, inline);
  }

  const markdown = `${entity}/frontend/markdown/src/lib/singlepage/variants.ts`;
  tree.write(
    markdown,
    read(tree, markdown).replace(
      "/sdk/model/src/lib/variants/singlepage",
      "/sdk/model",
    ),
  );

  return () => {
    tree.delete(`${controller}.ts`);
    for (const [file, contents] of layeredFiles) tree.write(file, contents);
  };
}

function compile(
  tree: Tree,
  entry: string,
  verify?: (program: ts.Program) => void,
) {
  const root = process.cwd();
  const config = ts.parseConfigFileTextToJson(
    "tsconfig.base.json",
    read(tree, "tsconfig.base.json"),
  );
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    { ...config.config.compilerOptions, noEmit: true },
    root,
  );
  const host = ts.createCompilerHost(options);
  const filesystemRead = host.readFile;
  const filesystemExists = host.fileExists;
  const filesystemDirectoryExists = host.directoryExists;
  function treePath(file: string) {
    const candidate = path.relative(root, file);
    if (!candidate.startsWith("..") && !path.isAbsolute(candidate)) {
      return candidate;
    }
    return undefined;
  }
  host.readFile = (file) => {
    const local = treePath(file);
    return (local && tree.read(local, "utf8")) || filesystemRead(file);
  };
  host.fileExists = (file) => {
    const local = treePath(file);
    return Boolean(local && tree.isFile(local)) || filesystemExists(file);
  };
  host.directoryExists = (directory) => {
    const local = treePath(directory);
    return (
      Boolean(local && tree.children(local).length) ||
      Boolean(filesystemDirectoryExists?.(directory))
    );
  };
  const program = ts.createProgram([path.resolve(root, entry)], options, host);
  const diagnostics = [...errors, ...ts.getPreEmitDiagnostics(program)];
  if (!diagnostics.length) {
    verify?.(program);
  }
  return ts.formatDiagnosticsWithColorAndContext(diagnostics, host);
}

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
