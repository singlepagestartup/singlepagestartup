/**
 * BDD Suite: a developer extends an existing API with a module.
 * Given: the project serves a blog and approves the new module.
 * When: the developer generates the module, adds an item model with a
 * Startup route, generates the same module again and removes it.
 * Then: regeneration preserves custom tasks and both item routes. Removing
 * the module disables its routes and leaves the blog online.
 */
import {
  readJson,
  readProjectConfiguration,
  type Tree,
  updateProjectConfiguration,
  workspaceRoot,
} from "@nx/devkit";
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { flushChanges } from "nx/src/generators/tree";
import { format } from "prettier";
import ts from "typescript";
import { moduleDependencyContract } from "../../utils/service-registries";
import { modelGenerator } from "../model/generator";
import { moduleGenerator } from "./generator";

function withGeneratedFiles<T>(tree: Tree, inspect: (root: string) => T): T {
  const root = mkdtempSync(join(tmpdir(), "sps-module-"));
  try {
    flushChanges(root, tree.listChanges());
    mkdirSync(join(root, "libs"), { recursive: true });
    for (const dir of ["node_modules", "libs/shared", "libs/providers"]) {
      symlinkSync(join(workspaceRoot, dir), join(root, dir), "junction");
    }
    return inspect(root);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

function requestApi(tree: Tree) {
  return withGeneratedFiles(tree, (root) => {
    const result = execFileSync(
      join(workspaceRoot, "node_modules/.bin/bun"),
      [
        "--no-install",
        "--no-env-file",
        "--tsconfig-override=tsconfig.base.json",
        "client.ts",
      ],
      {
        cwd: root,
        encoding: "utf8",
        stdio: "pipe",
        timeout: 10000,
        // Module startup creates a lazy database client. No request runs a query.
        env: {
          NODE_ENV: "test",
          DATABASE_USERNAME: "unused",
          DATABASE_PASSWORD: "unused",
        },
      },
    );
    return JSON.parse(result);
  });
}

async function addModule(name = "probe", appType = "Hono<Env>") {
  const tree = createTreeWithEmptyWorkspace({ formatter: "none" });
  tree.write(
    "tsconfig.base.json",
    readFileSync(join(workspaceRoot, "tsconfig.base.json")),
  );
  tree.write(moduleDependencyContract, "1. `" + name + "`\n");
  tree.write(
    "apps/api/app.ts",
    `import { Hono } from "hono";
    type Env = { Variables: { merchant: string } };
    import { mountApiModules } from "@sps/shared-backend-api";
    export const app = new ${appType}().basePath("/");
    export const apiModules = {
      blog: { describeRoutes: () => [], hono: new Hono().get("/", c => c.text("Latest posts")) },
    };
    mountApiModules(app, apiModules);`,
  );
  await moduleGenerator(tree, { module: name, action: "create" });
  return tree;
}

it("keeps Hono variables and generated child routes typed", async () => {
  const tree = await addModule();
  tree.write(
    "consumer.ts",
    `import { app, apiModules } from "./apps/api/app";
    app.get("/store", c => c.text(c.get("merchant")));
    const routes: string[] = apiModules.probe.apps.apps.map(child => child.route);
    // @ts-expect-error a child outside the module is unavailable
    apiModules.probe.apps.unknown;`,
  );

  withGeneratedFiles(tree, (root) => {
    const { options, fileNames, errors } = ts.parseJsonConfigFileContent(
      { ...readJson(tree, "tsconfig.base.json"), files: ["consumer.ts"] },
      ts.sys,
      root,
      { types: [] },
    );
    const program = ts.createProgram(fileNames, options);
    const entry = program.getSourceFile(fileNames[0])!;
    const diagnostics = [
      ...errors,
      ...program.getSyntacticDiagnostics(entry),
      ...program.getSemanticDiagnostics(entry),
    ];
    expect(
      ts.formatDiagnostics(diagnostics, ts.createCompilerHost(options)),
    ).toBe("");
  });
});

it("preserves a custom Nx task and keeps repository generation uncached", async () => {
  const tree = await addModule();
  const project = readProjectConfiguration(tree, "@sps/probe");
  const checkRuntime = { command: "bun --version" };
  updateProjectConfiguration(tree, "@sps/probe", {
    ...project,
    targets: { ...project.targets, checkRuntime },
  });

  await moduleGenerator(tree, { module: "probe", action: "create" });
  expect(readProjectConfiguration(tree, "@sps/probe").targets).toMatchObject({
    checkRuntime,
    "repository-generate": { cache: false },
    "models:repository-generate": { cache: false },
    "relations:repository-generate": { cache: false },
  });
});

it.each([
  ["probe", "Hono<Env>"],
  ["probe-store", "Hono"],
])(
  "preserves %s routes across regeneration in a %s API and detaches only that module",
  async (name, appType) => {
    const tree = await addModule(name, appType);
    await modelGenerator(tree, {
      module: name,
      name: "item",
      action: "create",
    });

    tree.write(
      `libs/modules/${name}/models/item/backend/app/api/src/lib/controller/startup/index.ts`,
      `import { inject, injectable } from "inversify";
    import { DI } from "@sps/shared-backend-api";
    import type { Service } from "../../service";
    import { Controller as Base } from "../singlepage";

    @injectable()
    export class Controller extends Base {
      constructor(@inject(DI.IService) service: Service) {
        super(service);
        this.bindHttpRoutes([
          ...this.httpRoutes,
          { method: "GET", path: "/stock/status", handler: c => c.text("In stock") },
        ]);
      }
    }`,
    );
    tree.write(
      "client.ts",
      `import { app, apiModules } from "./apps/api/app";
    const blog = await app.request("/api/blog");
    const stockPath = "/api/${name}/items/stock/status";
    const stock = await app.request(stockPath);
    const items = await app.request("/api/${name}/items/bulk", {
      method: "POST",
      body: new URLSearchParams({ data: "[]" }),
    });
    console.log(JSON.stringify({
      blog: { status: blog.status, text: await blog.text() },
      routes: apiModules["${name}"]?.describeRoutes().map(entry => entry.route),
      stock: { status: stock.status, text: stock.ok ? await stock.text() : undefined },
      registrations: app.routes.filter(r => r.method === "GET" && r.path === stockPath).length,
      status: items.status,
      error: items.status === 400 ? (await items.json()).error : undefined,
    }));`,
    );
    const blog = { status: 200, text: "Latest posts" };
    const installed = {
      blog,
      routes: ["/items"],
      stock: { status: 200, text: "In stock" },
      registrations: 1,
      status: 400,
      error: expect.stringMatching(/^Validation error/),
    };
    expect(requestApi(tree)).toEqual(installed);

    await moduleGenerator(tree, { module: name, action: "create" });
    expect(requestApi(tree)).toEqual(installed);

    const entry = "apps/api/app.ts";
    tree.write(
      entry,
      await format(tree.read(entry, "utf8")!, { parser: "typescript" }),
    );
    await moduleGenerator(tree, { module: name, action: "remove" });
    expect(requestApi(tree)).toEqual({
      blog,
      stock: { status: 404 },
      registrations: 0,
      status: 404,
    });
  },
);
