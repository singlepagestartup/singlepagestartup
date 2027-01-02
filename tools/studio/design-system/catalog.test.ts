/**
 * BDD Suite: Studio catalog generation.
 * Given: model schemas and authored flat or nested component variants.
 * When: the catalog rebuilds local records and public variant registries.
 * Then: authored variants and startup overrides remain available to consumers.
 */
import { afterEach, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { check, resolveConfig } from "prettier";
import {
  assembleEntity,
  fixtureId,
  fixtureRecord,
  readSchemaFields,
  scaffoldEntity,
} from "./catalog";
import { collectModuleInventory, moduleDirectoryPaths } from "./inventory";

const root = path.resolve(import.meta.dir, "../../..");
const temporary: string[] = [];
afterEach(() => {
  for (const directory of temporary.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

test("every native model has a public entry, both layers and local stories; Telegram is excluded", async () => {
  const inventory = await collectModuleInventory();
  expect(inventory.modules.some((module) => module.name === "telegram")).toBe(
    false,
  );
  const nativeModules = path.join(root, "libs/modules");
  const nativeModels = readdirSync(nativeModules, { withFileTypes: true })
    .filter((module) => module.isDirectory() && module.name !== "telegram")
    .flatMap((module) => {
      const models = path.join(nativeModules, module.name, "models");
      if (!existsSync(models)) return [];
      return readdirSync(models, { withFileTypes: true })
        .filter((model) => model.isDirectory())
        .map((model) => `${module.name}/${model.name}`);
    });
  expect(
    inventory.modules
      .flatMap((module) =>
        module.entities.map((entity) => `${module.name}/${entity.entity}`),
      )
      .sort(),
  ).toEqual(nativeModels.sort());
  expect(inventory.totals.representedEntities).toBe(nativeModels.length);
  for (const module of inventory.modules)
    for (const entity of module.entities) {
      expect(entity.entityType).toBe("model");
      const collection = "models";
      const directory = path.join(
        root,
        "apps/studio/modules",
        entity.module,
        entity.entity,
      );
      for (const file of [
        "Component.tsx",
        "index.ts",
        "interface.ts",
        "variants.ts",
        "singlepage/variants.ts",
        "startup/variants.ts",
      ])
        expect(existsSync(path.join(directory, file))).toBe(true);
      expect(entity.storyFiles?.length).toBeGreaterThan(0);
      const fixture = JSON.parse(
        readFileSync(
          path.join(directory, "singlepage/admin-v2-table/data.json"),
          "utf8",
        ),
      );
      const native = path.join(
        root,
        "libs/modules",
        entity.module,
        collection,
        entity.entity,
        "backend/repository/database/src/lib",
      );
      const fields = readSchemaFields(
        existsSync(path.join(native, "fields/startup.ts"))
          ? path.join(native, "fields/startup.ts")
          : path.join(native, "schema.ts"),
      );
      expect(fixture.schema.fields).toEqual(fields);
      for (const record of fixture.records) {
        expect(Object.keys(record)).toEqual(fields.map((field) => field.key));
        for (const field of fields) {
          if (field.target) {
            const target = JSON.parse(
              readFileSync(
                path.join(
                  root,
                  "apps/studio/modules",
                  field.target.module,
                  field.target.entity,
                  "singlepage/admin-v2-table/data.json",
                ),
                "utf8",
              ),
            );
            expect(
              target.records.some(
                (item: { id: string }) => item.id === record[field.key],
              ),
            ).toBe(true);
          }
        }
      }
    }
  expect(
    moduleDirectoryPaths({
      ...inventory,
      modules: [
        { name: "telegram", entities: [inventory.modules[0].entities[0]] },
      ],
    }),
  ).toEqual([]);
}, 30_000);

test("schema reading includes inherited fields, defaults, nullability and vector dimensions", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "studio-schema-"));
  temporary.push(directory);
  writeFileSync(
    path.join(directory, "singlepage.ts"),
    'import * as pg from "drizzle-orm/pg-core"; export const fields = { id: pg.uuid("id").primaryKey(), title: pg.text("title"), orderIndex: pg.integer("order_index").notNull().default(0), amount: pg.numeric("amount").notNull(), advance: pg.numeric("advance").notNull().default("0"), count: pg.numeric("count", {mode: "number"}).notNull() };',
  );
  writeFileSync(
    path.join(directory, "startup.ts"),
    'import * as pgCore from "drizzle-orm/pg-core"; import { fields as parentFields } from "./singlepage"; import { vector } from "drizzle-orm/pg-core/columns/vector_extension/vector"; export const fields = { ...parentFields, title: pgCore.text("title").notNull().default("owned"), embedding: vector("embedding", {dimensions: 3}).notNull() };',
  );
  const fields = readSchemaFields(path.join(directory, "startup.ts"));
  expect(fields.map((field) => field.key)).toEqual([
    "id",
    "title",
    "orderIndex",
    "amount",
    "advance",
    "count",
    "embedding",
  ]);
  expect(fields.find((field) => field.key === "title")).toMatchObject({
    nullable: false,
    default: "owned",
  });
  expect(fields.find((field) => field.key === "amount")).toMatchObject({
    numericMode: "string",
  });
  expect(fixtureRecord("example", "model", fields, 1)).toEqual({
    id: fixtureId("example", "model"),
    title: "model example 1",
    orderIndex: 0,
    amount: "1",
    advance: "0",
    count: 1,
    embedding: [0, 0, 0],
  });
});

test("JSON arrays retain their shape in local records", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "studio-json-"));
  temporary.push(directory);
  const file = path.join(directory, "schema.ts");
  writeFileSync(
    file,
    'import * as pgCore from "drizzle-orm/pg-core"; export const fields = { id: pgCore.uuid("id").primaryKey(), allowedMcpServerIds: pgCore.jsonb("allowed_mcp_server_ids").$type<string[]>().notNull() };',
  );
  const fields = readSchemaFields(file);
  expect(fields[1].jsonShape).toBe("array");
  expect(
    fixtureRecord("social", "profile", fields, 1).allowedMcpServerIds,
  ).toEqual([]);
});

test("assembling keeps variant aliases, startup overrides and authored files", async () => {
  const temporaryDirectory = path.join(root, "tmp");
  mkdirSync(temporaryDirectory, { recursive: true });
  const directory = mkdtempSync(
    path.join(temporaryDirectory, "studio-entries-"),
  );
  temporary.push(directory);
  const registry =
    'import { Component as Example } from "./example"; export const variants = { "owned-variant": Example };';
  for (const layer of ["singlepage", "startup"]) {
    mkdirSync(path.join(directory, layer, "example"), { recursive: true });
    writeFileSync(
      path.join(directory, layer, "example/Component.tsx"),
      `import type { IComponentProps } from "./interface"; export function Component(_props: IComponentProps) { return "${layer} view"; }`,
    );
    writeFileSync(
      path.join(directory, layer, "example/interface.ts"),
      'export const variant = "owned-variant"; export interface IComponentProps { variant?: typeof variant }',
    );
    writeFileSync(path.join(directory, layer, "variants.ts"), registry);
  }
  await assembleEntity(directory);
  await assembleEntity(directory);
  for (const layer of ["singlepage", "startup"]) {
    expect(
      readFileSync(path.join(directory, layer, "variants.ts"), "utf8"),
    ).toBe(registry);
    expect(
      readFileSync(
        path.join(directory, layer, "example/Component.tsx"),
        "utf8",
      ),
    ).toContain(`${layer} view`);
  }
  const { variants } = await import(path.join(directory, "variants.ts"));
  expect(Object.keys(variants)).toEqual(["owned-variant"]);
  const { Component: Model } = await import(path.join(directory, "index.ts"));
  expect(
    renderToStaticMarkup(createElement(Model, { variant: "owned-variant" })),
  ).toBe("startup view");
  expect(
    renderToStaticMarkup(createElement(Model, { variant: "unknown" })),
  ).toBe("");
});

test("reassembling nested variants preserves custom keys and startup rendering", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "studio-nested-entries-"));
  temporary.push(directory);
  const projectComponent =
    'import type { IComponentProps } from "./interface"; export function Component(_props: IComponentProps) { return "startup"; }';
  const projectRegistry =
    'import { Component as Selector } from "./agent/select/default/Component.tsx"; export const variants = { "choose-agent": Selector };';
  for (const layer of ["singlepage", "startup"]) {
    const selector = path.join(directory, layer, "agent/select/default");
    mkdirSync(selector, { recursive: true });
    writeFileSync(
      path.join(selector, "Component.tsx"),
      layer === "singlepage"
        ? 'import type { IComponentProps } from "./interface"; export function Component(_props: IComponentProps) { return "singlepage"; }'
        : projectComponent,
    );
    writeFileSync(
      path.join(selector, "interface.ts"),
      'export const variant = "choose-agent"; export interface IComponentProps { variant?: typeof variant }',
    );
    writeFileSync(path.join(directory, layer, "variants.ts"), projectRegistry);
  }
  const sidebar = path.join(directory, "singlepage/sidebar/default/project");
  mkdirSync(sidebar, { recursive: true });
  writeFileSync(
    path.join(sidebar, "Component.tsx"),
    'export function Component() { return "project sidebar"; }',
  );
  writeFileSync(
    path.join(sidebar, "interface.ts"),
    'export const variant = "sidebar-default-project"; export interface IComponentProps { variant?: typeof variant }',
  );
  for (let iteration = 0; iteration < 2; iteration++) {
    await assembleEntity(directory);
    const { variants } = await import(
      path.join(directory, "variants.ts") + `?iteration=${iteration}`
    );
    expect(Object.keys(variants).sort()).toEqual([
      "choose-agent",
      "sidebar-default-project",
    ]);
    expect(renderToStaticMarkup(createElement(variants["choose-agent"]))).toBe(
      "startup",
    );
    expect(
      readFileSync(
        path.join(directory, "startup/agent/select/default/Component.tsx"),
        "utf8",
      ),
    ).toBe(projectComponent);
    expect(
      readFileSync(path.join(directory, "startup/variants.ts"), "utf8"),
    ).toBe(projectRegistry);
    expect(
      renderToStaticMarkup(createElement(variants["sidebar-default-project"])),
    ).toBe("project sidebar");
  }
});

test("scaffolding preserves authored data and UI and skips relations and Telegram", async () => {
  const temporaryDirectory = path.join(root, "tmp");
  mkdirSync(temporaryDirectory, { recursive: true });
  const directory = mkdtempSync(
    path.join(temporaryDirectory, "studio-catalog-"),
  );
  temporary.push(directory);
  const inventory = await collectModuleInventory();
  const entity = inventory.modules.find((module) => module.name === "analytic")!
    .entities[0];
  const native = path.join(
    directory,
    "libs/modules",
    entity.module,
    "models",
    entity.entity,
    "backend/repository/database/src/lib",
  );
  mkdirSync(native, { recursive: true });
  writeFileSync(
    path.join(native, "schema.ts"),
    'import * as pgCore from "drizzle-orm/pg-core"; export const Table = pgCore.pgTable("metric", { id: pgCore.uuid("id").primaryKey(), variant: pgCore.text("variant").notNull().default("default") });',
  );
  await scaffoldEntity(directory, entity);
  const modelDirectory = path.join(
    directory,
    "apps/studio/modules",
    entity.module,
    entity.entity,
  );
  expect(readdirSync(path.join(modelDirectory, "startup")).sort()).toEqual([
    "interface.ts",
    "variants.ts",
  ]);
  const generatedSources = new Map(
    [
      "Component.tsx",
      "Skeleton.tsx",
      "singlepage/admin-v2-table/interface.ts",
      "singlepage/admin-v2-table/Component.stories.tsx",
      "startup/interface.ts",
      "startup/variants.ts",
    ].map((file) => {
      const source = path.join(modelDirectory, file);
      return [source, readFileSync(source, "utf8")] as const;
    }),
  );
  for (const [file, content] of generatedSources) {
    expect(
      await check(content, {
        ...(await resolveConfig(file, { editorconfig: true })),
        filepath: file,
      }),
      file,
    ).toBe(true);
  }
  await scaffoldEntity(directory, entity);
  for (const [file, content] of generatedSources)
    expect(readFileSync(file, "utf8"), file).toBe(content);
  const { variants: startup } = await import(
    path.join(modelDirectory, "startup/variants.ts")
  );
  expect(Object.keys(startup)).toEqual([]);
  const { Component: Model } = await import(
    path.join(modelDirectory, "Component.tsx")
  );
  expect(
    renderToStaticMarkup(createElement(Model, { variant: "admin-v2-card" })),
  ).toContain('data-variant="admin-v2-card"');
  const table = path.join(
    directory,
    "apps/studio/modules",
    entity.module,
    entity.entity,
    "singlepage/admin-v2-table",
  );
  writeFileSync(path.join(table, "data.json"), '{"owned": true}');
  writeFileSync(
    path.join(table, "Component.tsx"),
    "export function Component() { return <p>Owned records</p>; }",
  );
  await scaffoldEntity(directory, entity);
  expect(
    existsSync(
      path.join(directory, "apps/studio/modules", entity.module, "models"),
    ),
  ).toBe(false);
  expect(readFileSync(path.join(table, "data.json"), "utf8")).toBe(
    '{"owned": true}',
  );
  expect(readFileSync(path.join(table, "Component.tsx"), "utf8")).toContain(
    "Owned records",
  );
  expect(existsSync(path.join(table, "../list"))).toBe(false);
  const widgetEntity = { ...entity, entity: "widget" };
  const widgetNative = path.join(
    directory,
    "libs/modules",
    entity.module,
    "models/widget/backend/repository/database/src/lib",
  );
  mkdirSync(widgetNative, { recursive: true });
  writeFileSync(
    path.join(widgetNative, "schema.ts"),
    readFileSync(path.join(native, "schema.ts"), "utf8"),
  );
  await scaffoldEntity(directory, widgetEntity);
  const listStory = readFileSync(
    path.join(
      directory,
      "apps/studio/modules",
      entity.module,
      "widget/singlepage/list/Component.stories.tsx",
    ),
    "utf8",
  );
  expect(listStory).toContain("count: { control:");
  expect(listStory).toContain(
    'title: "Modules/Analytic/Widget/Singlepage/List"',
  );
  const tableStory = readFileSync(
    path.join(table, "Component.stories.tsx"),
    "utf8",
  );
  expect(tableStory).toContain(
    'title: "Modules/Analytic/' +
      entity.entity[0].toUpperCase() +
      entity.entity.slice(1) +
      '/Singlepage/Admin/V2/Table"',
  );
  expect(tableStory).toContain(
    'id: "modules-analytic-models-' +
      entity.entity +
      '-singlepage-admin-v2-table"',
  );
  const model = path.dirname(path.dirname(table));
  const own = path.join(model, "singlepage/owned-list");
  mkdirSync(own, { recursive: true });
  writeFileSync(
    path.join(own, "Component.tsx"),
    "export function Component() { return <p>Owned list</p>; }",
  );
  rmSync(path.join(model, "singlepage/list"), { recursive: true, force: true });
  writeFileSync(
    path.join(own, "interface.ts"),
    'export const variant = "list"; export interface IComponentProps { variant?: typeof variant }',
  );
  writeFileSync(
    path.join(model, "singlepage/variants.ts"),
    'import { Component as Owned } from "./owned-list/Component"; export const variants = { "list": Owned };',
  );
  await scaffoldEntity(directory, entity);
  expect(existsSync(path.join(model, "singlepage/list"))).toBe(false);
  const { variants: authoredVariants } = await import(
    path.join(model, "singlepage/variants.ts") + "?authored-list"
  );
  expect(renderToStaticMarkup(createElement(authoredVariants.list))).toBe(
    "<p>Owned list</p>",
  );
  await scaffoldEntity(directory, {
    ...entity,
    entityType: "relation",
    entity: "ignored-relation",
  });
  expect(
    existsSync(
      path.join(directory, "apps/studio/modules", entity.module, "relations"),
    ),
  ).toBe(false);
  expect(existsSync(path.join(table, "../find"))).toBe(false);
  await scaffoldEntity(directory, { ...entity, module: "telegram" });
  expect(existsSync(path.join(directory, "apps/studio/modules/telegram"))).toBe(
    false,
  );
});

test("schema refresh preserves authored records, views and UI props while adding and retiring fields", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "studio-schema-refresh-"));
  temporary.push(root);
  const native = path.join(
    root,
    "libs/modules/example/models/item/backend/repository/database/src/lib",
  );
  mkdirSync(native, { recursive: true });
  const schema = path.join(native, "schema.ts");
  const columns =
    'id: pgCore.uuid("id").primaryKey(), title: pgCore.text("title").notNull()';
  writeFileSync(
    schema,
    `import * as pgCore from "drizzle-orm/pg-core"; export const fields = { ${columns}, obsolete: pgCore.text("obsolete") };`,
  );
  const entity = {
    module: "example",
    entity: "item",
    entityType: "model",
  } as Parameters<typeof scaffoldEntity>[1];
  await scaffoldEntity(root, entity);
  const directory = path.join(root, "apps/studio/modules/example/item");
  const dataFile = path.join(directory, "singlepage/admin-v2-table/data.json");
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  data.records[0].title = "Authored title";
  data.presentation = { caption: "Owned presentation" };
  const id = data.records[0].id;
  writeFileSync(dataFile, JSON.stringify(data));
  const interfaceFile = path.join(
    directory,
    "singlepage/admin-v2-table/interface.ts",
  );
  writeFileSync(
    interfaceFile,
    readFileSync(interfaceFile, "utf8") +
      "\nexport interface IOwnedProps { description: string; }\n",
  );
  const viewFile = path.join(
    directory,
    "singlepage/admin-v2-table/Component.tsx",
  );
  writeFileSync(
    viewFile,
    "export function Component() { return <p>Authored view</p>; }",
  );
  writeFileSync(
    schema,
    `import * as pgCore from "drizzle-orm/pg-core"; export const fields = { ${columns}, metadata: pgCore.jsonb("metadata").notNull().default({}) };`,
  );
  await scaffoldEntity(root, entity);
  const refreshed = readFileSync(dataFile, "utf8");
  const refreshedInterface = readFileSync(interfaceFile, "utf8");
  await scaffoldEntity(root, entity);
  expect(readFileSync(interfaceFile, "utf8")).toBe(refreshedInterface);
  expect(JSON.parse(refreshed).presentation).toEqual({
    caption: "Owned presentation",
  });
  expect(readFileSync(dataFile, "utf8")).toBe(refreshed);
  const record = JSON.parse(refreshed).records[0];
  expect(record).toEqual({ id, title: "Authored title", metadata: {} });
  const contract = readFileSync(interfaceFile, "utf8");
  expect(contract).toContain("metadata: JsonValue");
  expect(contract).not.toContain("obsolete:");
  expect(contract).toContain("export interface IOwnedProps");
  expect(readFileSync(viewFile, "utf8")).toContain("Authored view");
});
