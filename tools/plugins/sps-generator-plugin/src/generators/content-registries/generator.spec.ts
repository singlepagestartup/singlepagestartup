import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { moduleDependencyContract } from "../../utils/service-registries";
import { sdkVariantKeys } from "../../utils/service-registries/markdown/sdk-variants";
import generate from "./generator";

it("registers every entity with both Markdown layers and preserves Startup overrides", () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `agent`\n2. `host`\n3. `example`\n");
  tree.write("apps/api/app.ts", "");
  const api = "backend/app/api/src/lib";
  for (const module of ["agent", "host", "example"]) {
    tree.write(`libs/modules/${module}/${api}/bootstrap.ts`, "");
  }
  const module = "libs/modules/example";
  const entity = `${module}/models/record`;
  const relation = `${module}/relations/records-to-labels`;
  tree.write(`${entity}/${api}/bootstrap.ts`, "");
  tree.write(`${relation}/${api}/bootstrap.ts`, "");
  tree.write(
    `${entity}/sdk/model/src/lib/index.ts`,
    'const FEATURED = "featured";\nexport const variants = ["default", FEATURED] as const;\n',
  );
  const repository = `${relation}/backend/repository/database`;
  tree.write(`${repository}/index.ts`, 'export * from "./src";\n');
  tree.write(`${repository}/src/index.ts`, 'export * from "./schema";\n');
  tree.write(
    `${repository}/src/schema.ts`,
    'export const additional = "additional";\nexport const supported = ["complementary"] as const;\n',
  );
  tree.write(
    `${relation}/sdk/model/src/lib/index.ts`,
    'import { additional, supported as extra } from "@sps/example/relations/records-to-labels/backend/repository/database";\nexport const variants = ["hidden", additional, ...extra, "default"];\n',
  );
  generate(tree);

  const manifest = `${module}/${api}/content.ts`;
  const host = `libs/modules/host/${api}/content-modules.ts`;
  expect(tree.read(manifest, "utf8")).toContain("record: modelRecord");
  expect(tree.read(manifest, "utf8")).toContain(
    '"records-to-labels": relationRecordsToLabels',
  );
  const initialManifest = tree.read(manifest, "utf8");
  expect(initialManifest).toContain(
    '@sps/example/models/record/frontend/markdown"',
  );
  expect(initialManifest).toContain(
    '@sps/example/relations/records-to-labels/frontend/markdown"',
  );
  expect(tree.read(host, "utf8")).toContain("content as contentExample");
  expect(tree.read(host, "utf8")).not.toContain("contentAgent");
  const apiManifest = "apps/api/content-modules.ts";
  expect(tree.read(apiManifest, "utf8")).toContain("agent: contentAgent");
  expect(tree.read(apiManifest, "utf8")).not.toContain("contentHost");
  expect(tree.read(apiManifest, "utf8")).not.toContain("contentExample");
  const markdown = `${entity}/frontend/markdown`;
  const entrypoint = `${markdown}/index.ts`;
  const base = `${markdown}/src/lib/singlepage/variants.ts`;
  const helpers = `${markdown}/src/lib/singlepage/helpers.ts`;
  const startup = `${markdown}/src/lib/startup/variants.ts`;
  const relationStartup = `${relation}/frontend/markdown/src/lib/startup/variants.ts`;
  const initialEntrypoint = tree.read(entrypoint, "utf8");
  const initialStartup = tree.read(startup, "utf8");
  expect(initialEntrypoint).toContain(
    "defineMarkdownModel(singlepage, startup)",
  );
  expect(initialStartup).toContain(
    "export const content = { variants: {} } satisfies IMarkdownModelOverride;",
  );
  expect(tree.read(relationStartup, "utf8")).toContain(
    "export const content = { variants: {} } satisfies IMarkdownRelationOverride;",
  );
  expect(tree.read(base, "utf8")).toContain("...nonPublicMarkdownModel");
  expect(tree.read(base, "utf8")).toContain('from "./featured"');
  expect(
    tree.read(`${markdown}/src/lib/singlepage/featured/Markdown.ts`, "utf8"),
  ).toContain("renderMarkdownHidden as render");
  expect(
    tree.read(
      `${relation}/frontend/markdown/src/lib/singlepage/complementary/Markdown.ts`,
      "utf8",
    ),
  ).toContain("renderMarkdownHidden as render");
  expect(
    tree.read(
      `${relation}/frontend/markdown/src/lib/singlepage/variants.ts`,
      "utf8",
    ),
  ).toContain("...nonPublicMarkdownRelation");
  expect(
    tree.read(
      `${relation}/frontend/markdown/src/lib/singlepage/additional/Markdown.ts`,
      "utf8",
    ),
  ).toContain("renderMarkdownHidden as render");
  expect(tree.read(`${relation}/frontend/markdown/index.ts`, "utf8")).toContain(
    "defineMarkdownRelation(singlepage, startup)",
  );

  const customBase =
    tree.read(base, "utf8") + "\nexport const manual = true;\n";
  const customStartup =
    "export const content = { variants: { default: false } };\n";
  const customHelper = "export const helper = true;\n";
  tree.write(base, customBase);
  tree.write(helpers, customHelper);
  tree.write(startup, customStartup);
  tree.write(relationStartup, customStartup);
  generate(tree);
  expect(tree.read(manifest, "utf8")).toBe(initialManifest);
  expect(tree.read(entrypoint, "utf8")).toContain(
    "defineMarkdownModel(singlepage, startup)",
  );
  expect(tree.read(entrypoint, "utf8")).toContain(
    'export * from "./src/lib/singlepage/helpers";',
  );
  expect(tree.read(base, "utf8")).toBe(customBase);
  expect(tree.read(startup, "utf8")).toBe(customStartup);
  expect(tree.read(relationStartup, "utf8")).toBe(customStartup);
  expect(tree.read(helpers, "utf8")).toBe(customHelper);

  tree.delete(helpers);
  tree.delete(startup);
  tree.delete(`${markdown}/src/lib/singlepage/featured/Markdown.ts`);
  generate(tree);
  expect(tree.read(entrypoint, "utf8")).toBe(initialEntrypoint);
  expect(tree.read(startup, "utf8")).toBe(initialStartup);
  expect(tree.read(base, "utf8")).toBe(customBase);
  expect(
    tree.read(`${markdown}/src/lib/singlepage/featured/Markdown.ts`, "utf8"),
  ).toContain("renderMarkdownHidden as render");
  expect(tree.read(manifest, "utf8")).toBe(initialManifest);
  tree.delete(`${relation}/${api}/bootstrap.ts`);
  generate(tree);
  expect(tree.read(manifest, "utf8")).not.toContain("relationRecordsToLabels");
  tree.write(
    moduleDependencyContract,
    "1. `agent`\n2. `other`\n3. `host`\n4. `example`\n",
  );
  tree.write(`libs/modules/other/${api}/bootstrap.ts`, "");
  generate(tree);
  expect(tree.read(apiManifest, "utf8")).toContain("other: contentOther");
  expect(tree.read(host, "utf8")).not.toContain("contentOther");
  const generated = tree.listChanges();
  generate(tree);
  expect(tree.listChanges()).toEqual(generated);
});

it("upgrades the prior Singlepage-only entrypoint and bootstraps Startup", () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `example`\n");
  const module = "libs/modules/example";
  const api = "backend/app/api/src/lib";
  const model = `${module}/models/record`;
  const markdown = `${model}/frontend/markdown`;
  const index = `${markdown}/index.ts`;
  const helperExport = 'export * from "./src/lib/singlepage/helpers";';
  tree.write(`${module}/${api}/bootstrap.ts`, "");
  tree.write(`${model}/${api}/bootstrap.ts`, "");
  tree.write(
    `${markdown}/src/lib/singlepage/helpers.ts`,
    "export const helper = true;\n",
  );
  tree.write(
    index,
    [
      "// Generated by the SPS content registry generator.",
      'import { defineMarkdownModel } from "@sps/shared-frontend-api";',
      'import { content as singlepage } from "./src/lib/singlepage/variants";',
      "",
      "export const content = defineMarkdownModel(singlepage);",
      "",
      helperExport,
      "",
    ].join("\n"),
  );
  generate(tree);
  expect(tree.read(index, "utf8")).toContain(
    'import { content as startup } from "./src/lib/startup/variants";',
  );
  expect(tree.read(index, "utf8")).toContain(
    "defineMarkdownModel(singlepage, startup)",
  );
  expect(tree.read(index, "utf8")).toContain(helperExport);
  expect(
    tree.read(`${markdown}/src/lib/startup/variants.ts`, "utf8"),
  ).toContain(
    "export const content = { variants: {} } satisfies IMarkdownModelOverride;",
  );
});

it("identifies downstream policies that still need to move and preserves manually maintained files", () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `example`\n");
  const module = "libs/modules/example";
  const api = "backend/app/api/src/lib";
  const model = `${module}/models/record`;
  const legacy = `${model}/${api}/service`;
  const markdown = `${model}/frontend/markdown`;
  const oldSinglepage = `${legacy}/singlepage/content/registry.ts`;
  const newSinglepage = `${markdown}/src/lib/singlepage/variants.ts`;
  const oldStartup = `${legacy}/startup/content/registry.ts`;
  const newStartup = `${markdown}/src/lib/startup/variants.ts`;
  const custom = "export const content = { variants: { default: {} } };\n";
  tree.write(`${module}/${api}/bootstrap.ts`, "");
  tree.write(`${model}/${api}/bootstrap.ts`, "");
  tree.write(oldSinglepage, custom);

  expect(() => generate(tree)).toThrow(
    `Move the Singlepage Markdown policy from ${oldSinglepage} to ${newSinglepage}`,
  );
  expect(tree.read(oldSinglepage, "utf8")).toBe(custom);
  expect(tree.isFile(newSinglepage)).toBe(false);
  tree.write(newSinglepage, "export const content = { variants: {} };\n");
  expect(() => generate(tree)).toThrow(
    `Move the Singlepage Markdown policy from ${oldSinglepage} to ${newSinglepage}`,
  );
  expect(tree.read(oldSinglepage, "utf8")).toBe(custom);
  tree.rename(oldSinglepage, newSinglepage);
  tree.write(oldStartup, custom);
  expect(() => generate(tree)).toThrow(
    `Move the Startup Markdown override from ${oldStartup} to ${newStartup}`,
  );
  expect(tree.read(oldStartup, "utf8")).toBe(custom);
  tree.rename(oldStartup, newStartup);
  generate(tree);
  expect(tree.read(newSinglepage, "utf8")).toContain(
    "variants: { default: {} }",
  );
  expect(tree.read(newSinglepage, "utf8")).toContain("renderers:");
  expect(tree.read(newStartup, "utf8")).toBe(custom);

  const path = `${markdown}/index.ts`;
  const previous = tree.read(path, "utf8");
  const customEntrypoint = `${previous}export const downstream = true;\n`;
  tree.write(path, customEntrypoint);
  expect(() => generate(tree)).toThrow(
    `Cannot overwrite a manually maintained entrypoint in ${path}`,
  );
  expect(tree.read(path, "utf8")).toBe(customEntrypoint);
});

it("includes every backend model and relation with both layers in its owning module manifest", () => {
  const moduleNames = [
    ...readFileSync(moduleDependencyContract, "utf8").matchAll(
      /^\d+\. `([a-z-]+)`$/gm,
    ),
  ].map((match) => match[1]);
  const api = "backend/app/api/src/lib";
  for (const module of moduleNames) {
    const root = `libs/modules/${module}`;
    const path = `${root}/${api}/content.ts`;
    const file = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
    );
    const variable = file.statements.find(ts.isVariableStatement);
    const initializer = variable?.declarationList.declarations[0].initializer;
    if (
      !initializer ||
      !ts.isSatisfiesExpression(initializer) ||
      !ts.isObjectLiteralExpression(initializer.expression)
    ) {
      throw new Error(`Invalid module content manifest at ${path}`);
    }

    for (const kind of ["models", "relations"]) {
      const directory = `${root}/${kind}`;
      const entities = existsSync(directory)
        ? readdirSync(directory)
            .filter((entity) =>
              existsSync(`${directory}/${entity}/${api}/bootstrap.ts`),
            )
            .sort()
        : [];
      const assignment = initializer.expression.properties
        .filter(ts.isPropertyAssignment)
        .find((property) => property.name.getText(file) === kind);
      if (
        !assignment ||
        !ts.isObjectLiteralExpression(assignment.initializer)
      ) {
        throw new Error(`Missing ${kind} in ${path}`);
      }
      const entries = assignment.initializer.properties.filter(
        ts.isPropertyAssignment,
      );
      const registered = entries
        .map((property) => property.name.getText(file).replaceAll('"', ""))
        .sort();
      expect({ module, kind, registered }).toEqual({
        module,
        kind,
        registered: entities,
      });
      for (const entry of entries) {
        const name = entry.name.getText(file).replaceAll('"', "");
        const target = `@sps/${module}/${kind}/${name}/frontend/markdown`;
        const statement = file.statements.find(
          (statement) =>
            ts.isImportDeclaration(statement) &&
            ts.isStringLiteral(statement.moduleSpecifier) &&
            statement.moduleSpecifier.text === target,
        );
        expect(statement?.getText(file)).toContain(
          `content as ${entry.initializer.getText(file)}`,
        );
        const markdown = `${root}/${kind}/${name}/frontend/markdown`;
        const index = readFileSync(`${markdown}/index.ts`, "utf8");
        for (const layer of ["singlepage", "startup"]) {
          expect(index).toContain(
            `import { content as ${layer} } from "./src/lib/${layer}/variants";`,
          );
          expect(existsSync(`${markdown}/src/lib/${layer}/variants.ts`)).toBe(
            true,
          );
        }
        const sdk = `${root}/${kind}/${name}/sdk/model/src/lib/index.ts`;
        const keys = sdkVariantKeys(
          (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined),
          sdk,
        );
        const singlepage = `${markdown}/src/lib/singlepage`;
        const registry = readFileSync(`${singlepage}/variants.ts`, "utf8");
        for (const key of new Set(["default", "hidden", ...keys])) {
          expect(registry).toContain(`from "./${key}";`);
          expect(
            ["index.ts", "Markdown.ts"].filter(
              (file) => !existsSync(`${singlepage}/${key}/${file}`),
            ),
          ).toEqual([]);
        }
      }
    }
  }
});
