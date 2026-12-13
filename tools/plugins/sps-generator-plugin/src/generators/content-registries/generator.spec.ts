import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { moduleDependencyContract } from "../../utils/service-registries";
import generate from "./generator";

it("registers model and relation kinds, prefers Startup, and restores Singlepage when the override is removed", () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write(moduleDependencyContract, "1. `agent`\n2. `host`\n3. `example`\n");
  tree.write("apps/api/app.ts", "");
  const api = "backend/app/api/src/lib";
  for (const module of ["agent", "host", "example"]) {
    tree.write(`libs/modules/${module}/${api}/bootstrap.ts`, "");
  }
  const module = "libs/modules/example";
  const entity = `${module}/models/record/${api}`;
  const relation = `${module}/relations/records-to-labels/${api}`;
  tree.write(`${entity}/bootstrap.ts`, "");
  tree.write(`${relation}/bootstrap.ts`, "");
  generate(tree);

  const manifest = `${module}/${api}/content.ts`;
  const host = `libs/modules/host/${api}/content-modules.ts`;
  expect(tree.read(manifest, "utf8")).toContain("record: undefined");
  expect(tree.read(manifest, "utf8")).toContain(
    '"records-to-labels": undefined',
  );
  expect(tree.read(host, "utf8")).toContain("content as contentExample");
  expect(tree.read(host, "utf8")).not.toContain("contentAgent");
  const apiManifest = "apps/api/content-modules.ts";
  expect(tree.read(apiManifest, "utf8")).toContain("agent: contentAgent");
  expect(tree.read(apiManifest, "utf8")).not.toContain("contentHost");
  expect(tree.read(apiManifest, "utf8")).not.toContain("contentExample");
  const base = `${entity}/service/singlepage/content/registry.ts`;
  const startup = `${entity}/service/startup/content/registry.ts`;
  tree.write(base, "export const content = { variants: {} };");
  tree.write(
    startup,
    'export { content } from "../../singlepage/content/registry";',
  );
  tree.write(
    `${relation}/service/singlepage/content/registry.ts`,
    "export const content = { variants: {} };",
  );
  generate(tree);
  expect(tree.read(manifest, "utf8")).toContain("record: modelRecord");
  expect(tree.read(manifest, "utf8")).toContain(
    '"records-to-labels": relationRecordsToLabels',
  );
  expect(tree.read(manifest, "utf8")).toContain(
    "/service/startup/content/registry",
  );
  expect(tree.read(manifest, "utf8")).not.toContain(
    "models/record/backend/app/api/src/lib/service/singlepage",
  );

  tree.delete(startup);
  generate(tree);
  expect(tree.read(manifest, "utf8")).not.toContain(
    "/service/startup/content/registry",
  );
  expect(tree.read(manifest, "utf8")).toContain(
    "models/record/backend/app/api/src/lib/service/singlepage",
  );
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

it("includes every backend model and relation in its owning module manifest", () => {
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
      const registered = assignment.initializer.properties
        .filter(ts.isPropertyAssignment)
        .map((property) => property.name.getText(file).replaceAll('"', ""))
        .sort();
      expect({ module, kind, registered }).toEqual({
        module,
        kind,
        registered: entities,
      });
    }
  }
});
