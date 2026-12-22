/**
 * BDD Suite: frontend component variant generator.
 *
 * Given: existing model and relation component registries are available in an in-memory Nx tree.
 * When: the frontend component variant generator creates and removes variants.
 * Then: variant files and registry entries are updated for both models and relations.
 */

import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { generateFiles, Tree } from "@nx/devkit";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { frontendComponentVariantGenerator } from "./generator";

describe("GIVEN: existing frontend component registries", () => {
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
   * BDD Scenario: model variant create and remove.
   *
   * Given: a model component registry has empty singlepage variants.
   * When: a model admin-v2 card variant is created and removed.
   * Then: files and registry references are added and then deleted.
   */
  it("WHEN: creating and removing a model variant THEN: model registry is updated", async () => {
    const tree = createTreeWithEmptyWorkspace();
    seedModelComponent(tree);

    await frontendComponentVariantGenerator(tree, {
      action: "create",
      entity: "category",
      level: "singlepage",
      module: "ecommerce",
      name: "admin-v2-card",
      path: "admin-v2/card",
      template: "admin-v2-card",
      type: "model",
    });

    const componentPath =
      "libs/modules/ecommerce/models/category/frontend/component/src/lib/singlepage/admin-v2/card/Component.tsx";
    const variantsPath =
      "libs/modules/ecommerce/models/category/frontend/component/src/lib/singlepage/variants.ts";

    expect(tree.exists(componentPath)).toBe(true);
    expect(readTreeFile(tree, variantsPath)).toContain('"admin-v2-card"');

    await frontendComponentVariantGenerator(tree, {
      action: "remove",
      entity: "category",
      level: "singlepage",
      module: "ecommerce",
      name: "admin-v2-card",
      path: "admin-v2/card",
      template: "admin-v2-card",
      type: "model",
    });

    expect(tree.exists(componentPath)).toBe(false);
    expect(readTreeFile(tree, variantsPath)).not.toContain('"admin-v2-card"');
  });

  /**
   * BDD Scenario: relation variant create and remove.
   *
   * Given: a relation component registry and repository schema imports identify relation models.
   * When: a relation admin-v2 table variant is created and removed.
   * Then: relation files and registry references are added and then deleted.
   */
  it("WHEN: creating and removing a relation variant THEN: relation registry is updated", async () => {
    const tree = createTreeWithEmptyWorkspace();
    seedRelationComponent(tree);

    await frontendComponentVariantGenerator(tree, {
      action: "create",
      entity: "categories-to-products",
      level: "singlepage",
      module: "ecommerce",
      name: "admin-v2-table",
      path: "admin-v2/table",
      template: "admin-v2-table",
      type: "relation",
    });

    const componentPath =
      "libs/modules/ecommerce/relations/categories-to-products/frontend/component/src/lib/singlepage/admin-v2/table/Component.tsx";
    const variantsPath =
      "libs/modules/ecommerce/relations/categories-to-products/frontend/component/src/lib/singlepage/variants.ts";

    expect(tree.exists(componentPath)).toBe(true);
    expect(readTreeFile(tree, componentPath)).toContain(
      'name="categories-to-products"',
    );
    expect(readTreeFile(tree, variantsPath)).toContain('"admin-v2-table"');

    await frontendComponentVariantGenerator(tree, {
      action: "remove",
      entity: "categories-to-products",
      level: "singlepage",
      module: "ecommerce",
      name: "admin-v2-table",
      path: "admin-v2/table",
      template: "admin-v2-table",
      type: "relation",
    });

    expect(tree.exists(componentPath)).toBe(false);
    expect(readTreeFile(tree, variantsPath)).not.toContain('"admin-v2-table"');
  });

  it.each([
    {
      file: "fields/singlepage.ts",
      relation: "widgets-to-presentations",
      declarations: `
        // Previously .references(() => Presentation.id) was listed first.
        const oldExample = ".references(() => Presentation.id)";
        export const fields = {
          widgetId: column.references(() => Widget.id),
          websiteBuilderModuleWidgetId: column.references(() => Presentation.id),
        };
      `,
    },
    {
      file: "schema.ts",
      relation: "widgets-to-presentations",
      declarations: `
        export const Table = pgTable("widgets_to_presentations", {
          widgetId: column.references(() => Widget.id),
          websiteBuilderModuleWidgetId: column.references(() => Presentation.id),
        });
      `,
    },
    {
      file: "schema.ts",
      relation: "widgets-to-website-builder-module-widgets",
      declarations: `
        export const Table = pgTable(
          "widgets_to_presentations",
          { widgetId: column, websiteBuilderModuleWidgetId: column },
          (t) => [
            pg.foreignKey({
              columns: [t.websiteBuilderModuleWidgetId],
              foreignColumns: [Presentation.id],
            }),
            pg.foreignKey({ columns: [t.widgetId], foreignColumns: [Widget.id] }),
          ],
        );
      `,
    },
  ])(
    "GIVEN: relation endpoints declared in $file WHEN: generating a variant THEN: it renders the intended foreign widget",
    async ({ file, relation, declarations }) => {
      const tree = createTreeWithEmptyWorkspace();
      const entity = `libs/modules/rbac/relations/${relation}`;
      const repository = `${entity}/backend/repository/database/src/lib`;
      const component = `${entity}/frontend/component/src/lib/singlepage`;
      tree.write(
        `${repository}/${file}`,
        `
        import { Table as Presentation } from "@sps/website-builder/models/widget/backend/repository/database";
        import { Table as Widget } from "@sps/rbac/models/widget/backend/repository/database/src/lib/schema";
        ${declarations}
        `,
      );
      if (file !== "schema.ts") {
        tree.write(
          `${repository}/schema.ts`,
          'import { fields } from "./fields"; export const Table = pgTable("widgets_to_presentations", fields);',
        );
      }
      tree.write(`${component}/variants.ts`, "export const variants = {};");
      tree.write(
        `${component}/interface.ts`,
        "export type IComponentProps = never;",
      );

      const variant = {
        action: "create",
        entity: relation,
        level: "singlepage",
        module: "rbac",
        name: "presentation",
        path: "presentation",
        template: "default",
        type: "relation",
      } as const;
      await frontendComponentVariantGenerator(tree, variant);
      expectRenderedEndpoint(
        tree,
        `${component}/presentation/Component.tsx`,
        "@sps/website-builder/models/widget/frontend/component",
        "presentation-id",
        "presentation",
      );

      // An explicit choice of sides still takes precedence over schema inference.
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        name: "owner",
        path: "owner",
        left_module_name: "website-builder",
        left_model_name: "widget",
        right_module_name: "rbac",
        right_model_name: "widget",
      });
      expectRenderedEndpoint(
        tree,
        `${component}/owner/Component.tsx`,
        "@sps/rbac/models/widget/frontend/component",
        "widget-id",
        "owner",
      );
    },
  );
  it.each([
    { type: "model", entity: "category" },
    { type: "relation", entity: "categories-to-products" },
  ] as const)(
    "renders a $type's picker through its public component, preserving project code on regeneration",
    async ({ type, entity }) => {
      const tree = createTreeWithEmptyWorkspace();
      if (type === "relation") seedRelationComponent(tree);
      const entityDirectory = type === "model" ? "models" : "relations";
      const root = `libs/modules/ecommerce/${entityDirectory}/${entity}/frontend/component`;
      seedPublicComponent(tree, root, type);
      const startup = `${root}/src/lib/startup/variants.ts`;
      const startupInterface = `${root}/src/lib/startup/interface.ts`;
      const startupPicker = `${root}/src/lib/startup/custom-picker/index.tsx`;
      const projectFiles = {
        [startup]:
          'import { Component as Picker } from "./custom-picker"; export const variants = { "admin-v2-select-input": Picker };',
        [startupInterface]:
          'export type IComponentProps = { variant: "admin-v2-select-input"; formFieldName: string };',
        [startupPicker]:
          '"use client"; export function Component(props: { formFieldName: string }) { return <p>project {props.formFieldName}</p>; }',
      };
      const variant = {
        action: "create",
        type,
        entity,
        module: "ecommerce",
        level: "singlepage",
        template: "admin-v2-select-input",
        name:
          type === "model" ? "admin v2 select input" : "admin-v2-select-input",
        path: "admin-v2/select-input",
      } as const;
      await frontendComponentVariantGenerator(tree, variant);
      expect(tree.children(root).sort()).toEqual(["index.ts", "src"]);
      expect(renderGeneratedPicker(tree, root)).toBe(
        `<p>${entity}:recordId:record-id</p>`,
      );
      for (const [file, contents] of Object.entries(projectFiles)) {
        tree.write(file, contents);
      }
      expect(renderGeneratedPicker(tree, root)).toBe("<p>project recordId</p>");

      const client = `${root}/src/lib/singlepage/admin-v2/select-input/client.tsx`;
      const customizedClient =
        '"use client"; export function Component() { return <p>local picker</p>; }';
      tree.write(client, customizedClient);
      const registry = `${root}/src/lib/singlepage/variants.ts`;
      const generatedRegistry = readTreeFile(tree, registry);
      await frontendComponentVariantGenerator(tree, variant);
      expect(tree.children(root).sort()).toEqual(["index.ts", "src"]);
      expect(readTreeFile(tree, client)).toBe(customizedClient);
      expect(readTreeFile(tree, registry)).toBe(generatedRegistry);
      for (const [file, contents] of Object.entries(projectFiles)) {
        expect(readTreeFile(tree, file)).toBe(contents);
      }
      expect(renderGeneratedPicker(tree, root)).toBe("<p>project recordId</p>");
      tree.write(startup, "export const variants = {};");
      expect(renderGeneratedPicker(tree, root)).toBe("<p>local picker</p>");
      tree.write(startup, projectFiles[startup]);

      await frontendComponentVariantGenerator(tree, {
        ...variant,
        action: "remove",
      });
      expect(tree.exists(client)).toBe(false);
      expect(tree.children(root).sort()).toEqual(["index.ts", "src"]);
      for (const [file, contents] of Object.entries(projectFiles)) {
        expect(readTreeFile(tree, file)).toBe(contents);
      }
      expect(renderGeneratedPicker(tree, root)).toBe("<p>project recordId</p>");
      tree.write(startup, "export const variants = {};");
      expect(renderGeneratedPicker(tree, root)).toBe("");
      tree.write(startup, projectFiles[startup]);

      await frontendComponentVariantGenerator(tree, variant);
      expect(tree.children(root).sort()).toEqual(["index.ts", "src"]);
      for (const [file, contents] of Object.entries(projectFiles)) {
        expect(readTreeFile(tree, file)).toBe(contents);
      }
      expect(renderGeneratedPicker(tree, root)).toBe("<p>project recordId</p>");
      tree.write(startup, "export const variants = {};");
      expect(renderGeneratedPicker(tree, root)).toBe(
        `<p>${entity}:recordId:record-id</p>`,
      );
    },
  );

  it("renders both relation form pickers through their public model components", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const modelRoot = "libs/modules/ecommerce/models";
    for (const entity of ["category", "product"]) {
      seedPublicComponent(
        tree,
        `${modelRoot}/${entity}/frontend/component`,
        "model",
      );
      await frontendComponentVariantGenerator(tree, {
        action: "create",
        type: "model",
        entity,
        module: "ecommerce",
        level: "singlepage",
        template: "admin-v2-select-input",
        name: "admin-v2-select-input",
        path: "admin-v2/select-input",
      });
    }
    const startup = `${modelRoot}/category/frontend/component/src/lib/startup`;
    tree.write(
      `${startup}/custom-picker/index.tsx`,
      `
      "use client";
      export function Component(props: { isServer: boolean; formFieldName: string; form: Record<string, string> }) {
        return <p>project:{String(props.isServer)}:{props.formFieldName}:{props.form[props.formFieldName]}</p>;
      }
    `,
    );
    tree.write(
      `${startup}/variants.ts`,
      'import { Component as Picker } from "./custom-picker"; export const variants = { "admin-v2-select-input": Picker };',
    );
    seedRelationComponent(tree);
    const relation =
      "libs/modules/ecommerce/relations/categories-to-products/frontend/component";
    await frontendComponentVariantGenerator(tree, {
      action: "create",
      type: "relation",
      entity: "categories-to-products",
      module: "ecommerce",
      level: "singlepage",
      template: "admin-v2-form",
      name: "admin-v2-form",
      path: "admin-v2/form",
    });

    const form = loadGeneratedComponent(
      tree,
      `${relation}/src/lib/singlepage/admin-v2/form/ClientComponent.tsx`,
      {
        "react-hook-form": {
          useForm: ({ defaultValues }: { defaultValues: unknown }) =>
            defaultValues,
        },
        "@hookform/resolvers/zod": { zodResolver: () => undefined },
        "@sps/ui-adapter": { FormField: () => null },
        "@sps/shared-frontend-components/singlepage/admin-v2/form/Component": {
          Component: ({ children }: { children: ReactNode }) => children,
        },
        "@sps/shared-frontend-client-hooks": {
          useGetAdminFormState: () => ({ status: "idle" }),
        },
      },
    );
    const html = renderToStaticMarkup(
      createElement(form, {
        variant: "admin-v2-form",
        language: "en",
        isServer: true,
        data: {
          id: "relation-id",
          categoryId: "category-id",
          productId: "product-id",
        },
      }),
    );
    expect(html).toBe(
      '<div class="flex flex-col gap-6"><p>project:false:categoryId:category-id</p><p>product:productId:product-id</p></div>',
    );
  });

  it.each([
    { type: "model", entity: "category" },
    { type: "relation", entity: "categories-to-products" },
  ] as const)(
    "generates a typed find-by-id for a $type and registers startup overrides",
    async ({ type, entity }) => {
      const tree = createTreeWithEmptyWorkspace();
      const entityDirectory = type === "model" ? "models" : "relations";
      const entityPlaceholder = type === "model" ? "[model]" : "[relation]";
      const componentRoot = `libs/modules/ecommerce/${entityDirectory}/${entity}/frontend/component`;
      const source = `${componentRoot}/src`;
      const templates = path.join(
        __dirname,
        "../../coder/root/libs/modules/[module]",
        entityDirectory,
        entityPlaceholder,
        "frontend/component/files",
      );
      generateFiles(tree, templates, componentRoot, { template: "" });
      const baseInterface = `${source}/lib/singlepage/interface.ts`;
      const whitespace = `\r\n${"\t".repeat(20_000)}`;
      tree.write(
        baseInterface,
        readTreeFile(tree, baseInterface).replace(
          "| never;",
          `|${whitespace}never;`,
        ),
      );
      tree.write(
        `${source}/lib/startup/interface.ts`,
        "export type IComponentProps = | \n\t | never;",
      );

      const variant = {
        action: "create",
        entity,
        type,
        module: "ecommerce",
        template: "find-by-id",
      } as const;
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        level: "singlepage",
        name: "find-by-id",
        path: "find-by-id",
      });
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        level: "singlepage",
        name: "other-record",
        path: "other-record",
      });
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        level: "startup",
        name: "find-by-id",
        path: "find-by-id",
      });
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        level: "startup",
        name: "custom record",
        path: "custom-record",
      });

      const override = `${source}/lib/startup/find-by-id/interface.ts`;
      tree.write(
        override,
        readTreeFile(tree, override).replace(
          "extends IParentComponentProps<IModel, typeof variant> {}",
          "extends IParentComponentProps<IModel, typeof variant> { startupLabel: string; }",
        ),
      );
      const startupFiles = [
        override,
        `${source}/lib/startup/find-by-id/index.tsx`,
        `${source}/lib/startup/find-by-id/client.tsx`,
        `${source}/lib/startup/find-by-id/server.tsx`,
        `${source}/lib/startup/variants.ts`,
        `${source}/lib/startup/interface.ts`,
      ];
      const startupSources = startupFiles.map((file) =>
        readTreeFile(tree, file),
      );
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        action: "remove",
        level: "singlepage",
        name: "find-by-id",
        path: "find-by-id",
      });
      await frontendComponentVariantGenerator(tree, {
        ...variant,
        level: "singlepage",
        name: "find-by-id",
        path: "find-by-id",
      });
      expect(startupFiles.map((file) => readTreeFile(tree, file))).toEqual(
        startupSources,
      );
      const base = `${source}/lib/singlepage/find-by-id`;
      expect(readTreeFile(tree, `${base}/index.tsx`)).toContain(
        '@sps/shared-frontend-components/singlepage/find-by-id"',
      );
      expect(readTreeFile(tree, `${base}/client.tsx`)).toContain(
        `@sps/ecommerce/${entityDirectory}/${entity}/sdk/client`,
      );
      expect(readTreeFile(tree, `${base}/server.tsx`)).toContain(
        `@sps/ecommerce/${entityDirectory}/${entity}/sdk/server`,
      );
      expect(readTreeFile(tree, `${source}/lib/startup/variants.ts`)).toContain(
        '"custom-record":CustomRecord',
      );
      expect(
        readTreeFile(tree, `${source}/lib/startup/custom-record/interface.ts`),
      ).toContain('export const variant = "custom-record" as const');
      expect(readTreeFile(tree, baseInterface)).toContain(
        `IHiddenComponentProps |${whitespace}never;`,
      );

      expectGeneratedContract(
        tree,
        source,
        `@sps/ecommerce/${entityDirectory}/${entity}/sdk`,
      );
    },
  );

  it.each([
    { type: "model", entity: "category" },
    { type: "relation", entity: "categories-to-products" },
  ] as const)(
    "GIVEN a generated $type row WHEN it is rendered THEN the reader and interactive view retain their own props",
    async ({ type, entity }) => {
      const tree = createTreeWithEmptyWorkspace();
      if (type === "relation") seedRelationComponent(tree);
      const entityDirectory = type === "model" ? "models" : "relations";
      const componentRoot = `libs/modules/ecommerce/${entityDirectory}/${entity}/frontend/component`;
      const source = `${componentRoot}/src/lib`;
      const templates = path.join(
        __dirname,
        "../../coder/root/libs/modules/[module]",
        entityDirectory,
        type === "model" ? "[model]" : "[relation]",
        "frontend/component/files",
      );
      generateFiles(tree, templates, componentRoot, { template: "" });

      const options = {
        action: "create",
        entity,
        type,
        module: "ecommerce",
      } as const;
      for (const [level, name, template, variantPath] of [
        ["singlepage", "admin-table-row", "admin-table-row", "admin/table-row"],
        [
          "singlepage",
          "admin-v2-table-row",
          "admin-v2-table-row",
          "admin-v2/table-row",
        ],
        [
          "startup",
          "admin-v2-table-row",
          "admin-v2-table-row",
          "admin-v2/table-row",
        ],
        ["startup", "custom-row", "admin-table-row", "custom-row"],
      ] as const) {
        await frontendComponentVariantGenerator(tree, {
          ...options,
          level,
          name,
          template,
          path: variantPath,
        });
      }

      const mutate = jest.fn();
      const mutateAsync = jest.fn().mockResolvedValue(undefined);
      const clientApi = { delete: jest.fn(() => ({ mutate, mutateAsync })) };
      const serverApi = {};
      const Provider = jest.fn();
      const Reader = jest.fn();
      const ParentRow = jest.fn();
      const AdminForm = jest.fn();
      const hidden = jest.fn(() => null);
      const sdk = `@sps/ecommerce/${entityDirectory}/${entity}/sdk`;
      const load = generatedModuleLoader(tree, {
        [`${sdk}/client`]: { api: clientApi, Provider },
        [`${sdk}/server`]: { api: serverApi },
        [`@sps/ecommerce/${entityDirectory}/${entity}/frontend/component`]: {
          Component: AdminForm,
        },
        "@sps/shared-frontend-components/singlepage/hidden": {
          Component: hidden,
        },
        "@sps/shared-frontend-components/singlepage/admin/table-row": {
          Component: Reader,
        },
        "@sps/shared-frontend-components/singlepage/admin-v2/table-row": {
          Component: Reader,
        },
        "@sps/shared-frontend-components/singlepage/admin/table-row/Component":
          { Component: ParentRow },
        "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component":
          { Component: ParentRow },
      });
      const { Component: PublicComponent } = load(`${source}/index.tsx`);
      const data = { id: "record", variant: "default" };
      const adminForm = jest.fn();
      const preview = jest.fn();
      const readOnly = true;
      const common = {
        language: "ru",
        isServer: false,
        module: "ecommerce",
        name: entity,
        data,
        adminForm,
      };
      const legacy = PublicComponent({ ...common, variant: "custom-row" });
      expect(legacy.type).toBe(
        load(`${source}/startup/custom-row/index.tsx`).Component,
      );
      expect(load(`${source}/startup/custom-row/interface.ts`).variant).toBe(
        "custom-row",
      );
      const legacyReader = legacy.type(legacy.props);
      expect(legacyReader.props).toMatchObject({
        Provider,
        clientApi,
        serverApi,
      });
      const legacyView = legacyReader.props.Component({
        ...legacyReader.props,
        api: clientApi,
      });
      expect(legacyView.props).toMatchObject(common);
      expect(legacyView.props).not.toHaveProperty("clientApi");
      expect(legacyView.props).not.toHaveProperty("api");
      const legacyRow = legacyView.type(legacyView.props);
      expect(legacyRow.props.adminForm).toBe(adminForm);
      legacyRow.props.onDelete();
      expect(mutate).toHaveBeenCalledWith({ id: data.id });

      const modern = PublicComponent({
        ...common,
        variant: "admin-v2-table-row",
        readOnly,
        preview,
      });
      expect(modern.type).toBe(
        load(`${source}/startup/admin-v2/table-row/index.tsx`).Component,
      );
      const modernReader = modern.type(modern.props);
      expect(modernReader.props).toMatchObject({
        Provider,
        clientApi,
        serverApi,
      });
      const modernView = modernReader.props.Component({
        ...modernReader.props,
        api: clientApi,
      });
      expect(modernView.props).toMatchObject({ ...common, readOnly, preview });
      expect(modernView.props).not.toHaveProperty("Provider");
      expect(modernView.props).not.toHaveProperty("serverApi");
      const modernRow = modernView.type(modernView.props);
      expect(modernRow.props).toMatchObject({
        type,
        readOnly,
        preview,
        adminForm,
      });
      await modernRow.props.onDelete();
      expect(mutateAsync).toHaveBeenCalledWith({ id: data.id });
      const fallbackForm = modernView
        .type({ ...modernView.props, adminForm: undefined })
        .props.adminForm();
      expect(fallbackForm).toMatchObject({
        type: AdminForm,
        props: {
          variant: "admin-v2-form",
          language: "ru",
          data,
          isServer: false,
        },
      });

      expect(PublicComponent({ ...common, variant: "hidden" }).type).toBe(
        hidden,
      );
      for (const variant of ["constructor", "toString", "not-registered"]) {
        expect(
          PublicComponent({ ...common, variant }).props.children,
        ).toBeUndefined();
        expect(PublicComponent({ ...common, variant }).type).toBe(
          generatedFragment,
        );
      }
    },
  );

  it.each(["models/[model]", "relations/[relation]"])(
    "GIVEN a parent admin table template for %s THEN form callbacks are created in the client view",
    (entityDirectory) => {
      const tree = createTreeWithEmptyWorkspace();
      const componentPath = "@sps/generated/frontend/component";
      const target = "generated/admin";
      generateFiles(
        tree,
        path.join(
          __dirname,
          "../../coder/root/libs/modules/[module]",
          entityDirectory,
          "frontend/component/templates/parent-admin-table",
        ),
        target,
        { template: "", model_frontend_component_import_path: componentPath },
      );
      const Model = jest.fn();
      const load = generatedModuleLoader(tree, {
        [componentPath]: { Component: Model },
      });
      const parent = load(`${target}/Component.tsx`).Component({
        language: "ru",
      });
      expect(parent.props).toEqual({ language: "ru" });
      const table = parent.type(parent.props);
      expect(table).toMatchObject({
        type: Model,
        props: { variant: "admin-table", isServer: false },
      });
      const data = { id: "row" };
      expect(table.props.adminForm({ data, language: "en" })).toMatchObject({
        type: Model,
        props: { variant: "admin-form", data, language: "en", isServer: false },
      });
    },
  );
});

const generatedFragment = Symbol("generated fragment");

/** Execute generated modules against an isolated, deterministic JSX and SDK runtime. */
function generatedModuleLoader(tree: Tree, mocks: Record<string, unknown>) {
  const cache = new Map<string, Record<string, any>>();
  const jsx = (type: unknown, props: Record<string, unknown>) => ({
    type,
    props,
  });
  const dependencies: Record<string, unknown> = {
    "react/jsx-runtime": { Fragment: generatedFragment, jsx, jsxs: jsx },
    react: {
      memo: (component: unknown) => component,
      useCallback: (callback: unknown) => callback,
    },
    ...mocks,
  };

  function load(file: string) {
    const cached = cache.get(file);
    if (cached) return cached;
    const output = ts.transpileModule(readTreeFile(tree, file), {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
      fileName: file,
    }).outputText;
    const exports: Record<string, any> = {};
    cache.set(file, exports);

    function requireModule(specifier: string) {
      if (Object.hasOwn(dependencies, specifier))
        return dependencies[specifier];
      const resolved = path.posix.join(path.posix.dirname(file), specifier);
      const candidate = [
        `${resolved}.tsx`,
        `${resolved}.ts`,
        `${resolved}/index.tsx`,
        `${resolved}/index.ts`,
      ].find((entry) => tree.exists(entry));
      if (!candidate)
        throw new Error(`Unknown generated dependency: ${file} → ${specifier}`);
      return load(candidate);
    }

    new Function("require", "exports", output)(requireModule, exports);
    return exports;
  }

  return load;
}

function seedPublicComponent(
  tree: Tree,
  root: string,
  type: "model" | "relation",
) {
  const entityDirectory =
    type === "model" ? "models/[model]" : "relations/[relation]";
  generateFiles(
    tree,
    path.join(
      __dirname,
      `../../coder/root/libs/modules/[module]/${entityDirectory}/frontend/component/files`,
    ),
    root,
    { template: "" },
  );
  generateFiles(
    tree,
    path.join(__dirname, "../../utils/create-sps-react-library/files"),
    root,
    { template: "" },
  );
}

function renderGeneratedPicker(tree: Tree, root: string) {
  const Component = loadGeneratedComponent(tree, `${root}/index.ts`);
  return renderToStaticMarkup(
    createElement(Component, {
      variant: "admin-v2-select-input",
      language: "en",
      form: { recordId: "record-id" },
      formFieldName: "recordId",
      isServer: false,
    }),
  );
}

function loadGeneratedComponent(
  tree: Tree,
  entrypoint: string,
  externals: Record<string, unknown> = {},
) {
  const modules = new Map<string, Record<string, unknown>>();
  const input =
    "@sps/shared-frontend-components/singlepage/admin-v2/select-input";
  function load(file: string) {
    const cached = modules.get(file);
    if (cached) return cached;
    const source = tree.read(file, "utf8");
    if (source === null) throw new Error(`Missing generated module: ${file}`);
    const { outputText } = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    });
    const exports: Record<string, unknown> = {};
    modules.set(file, exports);
    runInNewContext(outputText, {
      exports,
      require: (specifier: string) => {
        if (specifier === "react/jsx-runtime")
          return jest.requireActual(specifier);
        if (specifier in externals) return externals[specifier];
        if (specifier === "@sps/shared-frontend-components/singlepage/hidden")
          return { Component: () => null };
        if (specifier === input || specifier === `${input}/Component`)
          return {
            Component: () => {
              throw new Error("Unexpected picker reader branch");
            },
          };
        if (specifier === `${input}/client`) {
          return {
            ClientSelectInput: (props: {
              variant: string;
              isServer: boolean;
              api: { entity: string; kind: string };
              form: Record<string, string>;
              formFieldName: string;
            }) => {
              expect(props.variant).toBe("admin-v2-select-input");
              expect(props.isServer).toBe(false);
              expect(props.api.kind).toBe("client");
              return createElement(
                "p",
                null,
                `${props.api.entity}:${props.formFieldName}:${props.form[props.formFieldName]}`,
              );
            },
          };
        }
        const sdk = specifier.match(
          /^@sps\/ecommerce\/(?:models|relations)\/([^/]+)\/sdk\/(client|server|model)$/,
        );
        if (sdk)
          return {
            api: {
              entity: sdk[1],
              kind: sdk[2],
              create: () => ({}),
              update: () => ({}),
            },
            variants: ["default"],
          };
        const target = specifier.startsWith(".")
          ? path.posix.join(path.posix.dirname(file), specifier)
          : specifier.startsWith("@sps/") &&
              specifier.endsWith("/frontend/component")
            ? `libs/modules/${specifier.slice("@sps/".length)}`
            : undefined;
        if (!target) throw new Error(`Unexpected import: ${specifier}`);
        const resolved = [
          target,
          `${target}.tsx`,
          `${target}.ts`,
          `${target}/index.tsx`,
          `${target}/index.ts`,
        ].find((candidate) => tree.isFile(candidate));
        if (!resolved)
          throw new Error(`Cannot resolve ${specifier} from ${file}`);
        return load(resolved);
      },
    });
    return exports;
  }
  const { Component } = load(entrypoint);
  if (typeof Component !== "function")
    throw new Error(`Missing generated component: ${entrypoint}`);
  return Component as ComponentType<Record<string, unknown>>;
}

function expectRenderedEndpoint(
  tree: Tree,
  file: string,
  targetImport: string,
  targetId: string,
  variant: string,
) {
  const { outputText } = ts.transpileModule(readTreeFile(tree, file), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports: { Component?: ComponentType<Record<string, unknown>> } = {};
  const requireModule = (module: string) => {
    if (module === "react/jsx-runtime") {
      return jest.requireActual(module);
    }
    if (module === "@sps/shared-frontend-client-utils") {
      return { cn: () => "" };
    }
    if (module === targetImport) {
      return {
        Component: (props: {
          variant: string;
          apiProps: { params: { filters: { and: unknown[] } } };
        }) => {
          expect(props.variant).toBe("find");
          expect(props.apiProps.params.filters.and).toEqual([
            { column: "id", method: "eq", value: targetId },
          ]);
          return createElement("span", null, targetId);
        },
      };
    }
    throw new Error(`Unexpected import in generated renderer: ${module}`);
  };
  runInNewContext(outputText, { exports, require: requireModule });
  if (!exports.Component) {
    throw new Error(`Missing component in ${file}`);
  }
  const html = renderToStaticMarkup(
    createElement(exports.Component, {
      variant,
      language: "en",
      isServer: true,
      data: {
        id: "relation-id",
        widgetId: "widget-id",
        websiteBuilderModuleWidgetId: "presentation-id",
      },
    }),
  );
  expect(html).toContain(`<span>${targetId}</span>`);
}

function expectGeneratedContract(tree: Tree, source: string, sdk: string) {
  const virtualRoot = path.resolve(tree.root, source);
  const declarations = path.join(virtualRoot, "externals.d.ts");
  const consumer = path.join(virtualRoot, "consumer.ts");
  const files = new Map([
    [
      declarations,
      `
      declare module "client-only";
      declare module "server-only";
      declare module "${sdk}/model" { export interface IModel { id: string } }
      declare module "${sdk}/client" { export const api: any, Provider: any }
      declare module "${sdk}/server" { export const api: any }
      declare module "@sps/shared-frontend-components/singlepage/hidden/interface" {
        export interface IComponentProps { variant: "hidden" }
      }
      declare module "@sps/shared-frontend-components/singlepage/hidden" {
        export const Component: any;
      }
      declare module "@sps/shared-frontend-components/singlepage/find-by-id" {
        export const Component: any;
      }
      declare module "@sps/shared-frontend-components/singlepage/find-by-id/client" {
        export const Component: any;
      }
      declare module "@sps/shared-frontend-components/singlepage/find-by-id/server" {
        export const Component: any;
      }
      declare module "react" {
        export type ReactNode = unknown;
        export type Dispatch<T> = (value: T) => void;
        export type SetStateAction<T> = T | ((previous: T) => T);
      }
      declare module "@sps/ui-adapter" {
        export interface ISpsComponentBase { language: string; isServer: boolean }
      }
    `,
    ],
    [
      consumer,
      `
      import { Component, type IComponentProps } from "./index";
      import { variants } from "./lib/variants";
      const inputs = { language: "en", isServer: false, id: "record-id" };
      const replacement: IComponentProps = { ...inputs, variant: "find-by-id", startupLabel: "custom" };
      Component(replacement);
      Component({ ...inputs, variant: "other-record" });
      Component({ ...inputs, variant: "custom-record", children: ({ data }) => data?.id });
      // @ts-expect-error The public contract requires the startup prop for the replaced variant.
      Component({ ...inputs, variant: "find-by-id" });
      // @ts-expect-error The startup record has its own discriminant.
      Component({ ...inputs, variant: "custom record" });
      variants["find-by-id"](replacement);
      // @ts-expect-error The effective registry also selects the startup component.
      variants["find-by-id"]({ ...inputs, variant: "find-by-id" });
    `,
    ],
  ]);
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.Preserve,
    paths: {
      "@sps/shared-frontend-components/singlepage/find-by-id/interface": [
        path.resolve(
          __dirname,
          "../../../../../../libs/shared/frontend/components/src/lib/singlepage/find-by-id/interface.ts",
        ),
      ],
    },
  };
  const host = ts.createCompilerHost(options);
  const { directoryExists, fileExists, readFile, getSourceFile } = host;
  const virtualPath = (file: string) => path.relative(tree.root, file);
  const isGenerated = (file: string) =>
    file.startsWith(`${virtualRoot}${path.sep}`);
  const content = (file: string) =>
    files.get(file) ??
    (isGenerated(file)
      ? tree.read(virtualPath(file))?.toString("utf8")
      : undefined);
  host.directoryExists = (directory) =>
    directory.startsWith(virtualRoot) || Boolean(directoryExists?.(directory));
  host.fileExists = (file) =>
    files.has(file) ||
    (isGenerated(file) && tree.exists(virtualPath(file))) ||
    fileExists(file);
  host.readFile = (file) => content(file) ?? readFile(file);
  host.getSourceFile = (
    file,
    languageVersion,
    onError,
    shouldCreateNewSourceFile,
  ) => {
    const sourceText = content(file);
    return sourceText !== undefined
      ? ts.createSourceFile(file, sourceText, languageVersion, true)
      : getSourceFile(
          file,
          languageVersion,
          onError,
          shouldCreateNewSourceFile,
        );
  };
  const program = ts.createProgram([consumer, declarations], options, host);
  expect(
    ts
      .getPreEmitDiagnostics(program)
      .map(({ messageText }) =>
        ts.flattenDiagnosticMessageText(messageText, "\n"),
      ),
  ).toEqual([]);
}

function seedModelComponent(tree: Tree) {
  tree.write(
    "libs/modules/ecommerce/models/category/frontend/component/src/lib/singlepage/variants.ts",
    "export const variants = {};",
  );
  tree.write(
    "libs/modules/ecommerce/models/category/frontend/component/src/lib/singlepage/interface.ts",
    "export type IComponentProps = never;",
  );
}

function seedRelationComponent(tree: Tree) {
  tree.write(
    "libs/modules/ecommerce/relations/categories-to-products/backend/repository/database/src/lib/schema.ts",
    'import { Table as Category } from "@sps/ecommerce/models/category/backend/repository/database";\nimport { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";\n',
  );
  tree.write(
    "libs/modules/ecommerce/relations/categories-to-products/frontend/component/src/lib/singlepage/variants.ts",
    "export const variants = {};",
  );
  tree.write(
    "libs/modules/ecommerce/relations/categories-to-products/frontend/component/src/lib/singlepage/interface.ts",
    "export type IComponentProps = never;",
  );
}

function readTreeFile(tree: Tree, path: string) {
  return tree.read(path)?.toString("utf8") ?? "";
}
