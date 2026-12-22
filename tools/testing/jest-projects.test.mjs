/**
 * BDD Suite: selecting Jest projects for a framework or Startup workspace.
 * Given: config files and their effective Nx project targets.
 * When: a developer selects a test lane.
 * Then: new projects participate automatically and missing registrations name
 *       every skipped configuration before Nx starts any test.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { selectJestProjects } from "./jest-projects.mjs";

function workspace(t, files) {
  const root = mkdtempSync(join(tmpdir(), "sps-jest-projects-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "export default {};");
  }
  return root;
}

test("includes a new Startup library and an empty application while ignoring generated copies", (t) => {
  const root = workspace(t, [
    "apps/empty/jest.config.ts",
    "products/shop/jest.config.ts",
    "products/shop/jest.integration.config.ts",
    "products/shop/dist/jest.config.ts",
    "products/shop/node_modules/other/jest.config.ts",
    "apps/empty/coverage/jest.config.ts",
  ]);
  const graph = {
    nodes: {
      empty: {
        name: "empty",
        data: { root: "apps/empty", targets: { "jest:test": {} } },
      },
      shop: {
        name: "@startup/cart",
        data: {
          root: "products/shop",
          targets: { "jest:test": {}, "jest:integration": {} },
        },
      },
    },
  };
  assert.deepEqual(selectJestProjects(root, graph), [
    { name: "empty", root: "apps/empty", config: "apps/empty/jest.config.ts" },
    {
      name: "@startup/cart",
      root: "products/shop",
      config: "products/shop/jest.config.ts",
    },
  ]);
  assert.deepEqual(selectJestProjects(root, graph, "integration"), [
    {
      name: "@startup/cart",
      root: "products/shop",
      config: "products/shop/jest.integration.config.ts",
    },
  ]);
});

test("reports both a missing nested owner and a missing target with their paths", (t) => {
  const root = workspace(t, [
    "libs/cart/jest.config.ts",
    "libs/cart/checkout/jest.config.ts",
    "tools/catalog/jest.config.ts",
  ]);
  const graph = {
    nodes: {
      cart: {
        name: "cart",
        data: { root: "libs/cart", targets: { "jest:test": {} } },
      },
      catalog: {
        name: "catalog",
        data: { root: "tools/catalog", targets: { "jest:integration": {} } },
      },
    },
  };
  assert.throws(
    () => selectJestProjects(root, graph),
    (error) => {
      assert.match(
        error.message,
        /libs\/cart\/checkout\/jest\.config\.ts.*Nx project/,
      );
      assert.match(
        error.message,
        /tools\/catalog\/jest\.config\.ts.*jest:test.*tools\/catalog\/project\.json/,
      );
      return true;
    },
  );
});

test("a unit target cannot stand in for the missing integration target", (t) => {
  const root = workspace(t, ["libs/notify/jest.integration.config.ts"]);
  const graph = {
    nodes: {
      notify: {
        name: "notify",
        data: { root: "libs/notify", targets: { "jest:test": {} } },
      },
    },
  };
  assert.throws(
    () => selectJestProjects(root, graph, "integration"),
    /libs\/notify\/jest\.integration\.config\.ts.*jest:integration/,
  );
  assert.throws(
    () => selectJestProjects(root, graph, "unit"),
    /No jest\.config\.ts/,
  );
});

test("Jest separates TS and TSX units from integrations and reserves scenarios for the API", (t) => {
  const rootDir = workspace(t, [
    "cart.spec.ts",
    "cart.spec.tsx",
    "cart.integration.spec.ts",
    "cart.integration.spec.tsx",
    "cart.scenario.spec.ts",
    "cart.scenario.spec.tsx",
    "cart/unit.spec.ts",
    "cart/refund.spec.tsx",
    "cart/integration.spec.ts",
    "cart/integration.spec.tsx",
    "cart/scenario.spec.ts",
    "cart/scenario.spec.tsx",
  ]);
  const workspaceRoot = resolve(import.meta.dirname, "../..");
  symlinkSync(
    join(workspaceRoot, "node_modules"),
    join(rootDir, "node_modules"),
    "junction",
  );
  function list(preset) {
    const output = execFileSync(
      process.execPath,
      [
        fileURLToPath(import.meta.resolve("jest/bin/jest")),
        "--listTests",
        "--runInBand",
        "--json",
        "--config",
        JSON.stringify({ rootDir, preset: join(workspaceRoot, preset) }),
      ],
      { encoding: "utf8", timeout: 15000 },
    );
    return JSON.parse(output)
      .map((path) => basename(path))
      .sort();
  }
  for (const preset of ["jest.server-preset.js", "jest.client-preset.js"]) {
    assert.deepEqual(list(preset), [
      "cart.spec.ts",
      "cart.spec.tsx",
      "refund.spec.tsx",
      "unit.spec.ts",
    ]);
  }
  assert.deepEqual(list("jest.integration-preset.js"), [
    "cart.integration.spec.ts",
    "cart.integration.spec.tsx",
    "integration.spec.ts",
    "integration.spec.tsx",
  ]);
});

test("a mistyped project or an exclusion that empties the lane fails before Jest runs", () => {
  for (const filters of [
    ["--projects=sps-missing-project-240"],
    ["-p", "host", "--exclude=host"],
  ]) {
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [
            join(import.meta.dirname, "test-scoped.mjs"),
            "unit",
            ...filters,
            "--listTests",
          ],
          {
            cwd: resolve(import.meta.dirname, "../.."),
            stdio: "pipe",
            timeout: 60000,
          },
        ),
      (error) => {
        assert.equal(error.status, 1);
        assert.match(
          error.stderr.toString(),
          /No Jest project matches .* for jest:test/,
        );
        return true;
      },
    );
  }
});
