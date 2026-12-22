/**
 * BDD Suite: running one unit test file from the workspace.
 * Given: a nested Startup project with runnable, skipped and excluded files.
 * When: a developer selects a path from the terminal or editor.
 * Then: only that file runs, the CLI rejects empty and unsuccessful reports
 * including reports from a target that exits successfully, and invalid selections run no tests.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const cli = join(import.meta.dirname, "test-file.mjs");
const nested = "libs/store/startup cart";
const selected = nested + "/[language]/cart price.spec.js";
const failing = nested + "/failing.spec.js";
const mixed = nested + "/mixed.spec.js";
const excluded = nested + "/ignored.spec.js";
const skipped = nested + "/skipped.spec.js";

function fixture(t, startupTarget = {}) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "sps-one-file-")));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, "workspace");
  const marker = join(root, "executed.txt");
  function write(path, content) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  write(
    "package.json",
    JSON.stringify({ name: "test-fixture", private: true }),
  );
  write(
    "nx.json",
    JSON.stringify({
      targetDefaults: {
        "jest:test": {
          executor: "nx:run-commands",
          options: {
            command:
              'node node_modules/jest/bin/jest.js --config "{projectRoot}/jest.config.ts" --passWithNoTests --runInBand',
          },
        },
      },
    }),
  );
  symlinkSync(
    resolve(import.meta.dirname, "../../node_modules"),
    join(root, "node_modules"),
    "junction",
  );
  for (const [directory, name] of [
    ["libs/store", "store"],
    [nested, "@startup/basket"],
  ]) {
    write(
      directory + "/project.json",
      JSON.stringify({
        name,
        targets: { "jest:test": directory === nested ? startupTarget : {} },
      }),
    );
    const ignored = ["/ignored.spec.js$", "/node_modules/"];
    if (directory !== nested) ignored.push("/startup cart/");
    write(
      directory + "/jest.config.ts",
      `export default { testPathIgnorePatterns: ${JSON.stringify(ignored)} };`,
    );
  }
  function spec(file, fails = false) {
    write(
      file,
      `test("records which file ran", () => {
      require("node:fs").appendFileSync(process.env.SPS_EXECUTED_FILES, __filename + "\\n");
      ${fails ? 'throw new Error("Controlled fixture failure");' : ""}
    });`,
    );
  }
  spec(selected);
  spec(failing, true);
  write(
    mixed,
    `const mark = () => require("node:fs").appendFileSync(process.env.SPS_EXECUTED_FILES, __filename + "\\n");
    test("passes", mark);
    test("fails", () => { mark(); throw new Error("Controlled mixed fixture failure"); });`,
  );
  spec(excluded);
  write(
    skipped,
    'test.skip("skipped until a dependency is available", () => {});',
  );
  spec(nested + "/order.integration.spec.ts");
  spec(nested + "/order/integration.spec.ts");
  spec("libs/modules/shop/order/scenario.spec.tsx");
  spec("apps/api/specs/scenario/startup/issue-7/order.scenario.spec.ts");
  spec("../workspace-other/file.spec.js");
  symlinkSync(join(temp, "workspace-other"), join(root, "outside"), "junction");
  return {
    root,
    executed: () =>
      existsSync(marker) ? readFileSync(marker, "utf8").trim().split("\n") : [],
    run: (...args) => {
      const result = spawnSync(process.execPath, [cli, ...args], {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          NX_WORKSPACE_ROOT_PATH: root,
          SPS_EXECUTED_FILES: marker,
        },
        timeout: 30000,
      });
      if (result.error) throw result.error;
      assert.equal(result.signal, null);
      return result;
    },
  };
}

test("lists and runs one literal nested path, then propagates a failing test", (t) => {
  const { root, run, executed } = fixture(t);
  const absolute = join(root, selected);
  const list = run(selected, "--listTests");
  assert.equal(list.status, 0, list.stdout + list.stderr);
  assert.equal(list.stdout.trim(), absolute);
  assert.deepEqual(executed(), []);

  const passed = run(absolute);
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.deepEqual(executed(), [absolute]);
  const failed = run(failing);
  assert.notEqual(failed.status, 0);
  assert.match(failed.stdout + failed.stderr, /Controlled fixture failure/);
  assert.deepEqual(executed(), [absolute, join(root, failing)]);
});

test("rejects a mixed test report even if the Startup target masks Jest's failure", (t) => {
  const { root, run, executed } = fixture(t, {
    options: {
      command:
        'sh -c \'node node_modules/jest/bin/jest.js --config "{projectRoot}/jest.config.ts" --passWithNoTests --runInBand "$@" || true\' sh',
    },
  });
  const absolute = join(root, mixed);
  const listed = run(mixed, "--listTests");
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  assert.equal(listed.stdout.trim(), absolute);
  assert.deepEqual(executed(), []);

  const result = run(mixed);
  assert.deepEqual(executed(), [absolute, absolute]);
  assert.match(
    result.stdout + result.stderr,
    /Controlled mixed fixture failure/,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /reported a failed test run.*mixed\.spec\.js/i);
});

test("can list a skipped suite but never reports it as a passing run", (t) => {
  const { root, run, executed } = fixture(t);
  const listed = run(skipped, "--listTests");
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  assert.equal(listed.stdout.trim(), join(root, skipped));
  const result = run(skipped);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no passing tests.*skipped\.spec\.js/i);
  assert.deepEqual(executed(), []);
});

test("refuses a Startup target that drops the selection before any test runs", (t) => {
  const { run, executed } = fixture(t, {
    defaultConfiguration: "local",
    configurations: { local: { forwardAllArgs: false } },
  });
  const result = run(selected, "--listTests");
  assert.deepEqual(executed(), []);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /@startup\/basket:jest:test.*forward/i);
});

test("rejects ambiguous or excluded files and directs other lanes to their commands", (t) => {
  const { run, executed } = fixture(t);
  for (const [args, message] of [
    [[], /Usage/],
    [[selected, failing], /Usage/],
    [[selected, "--watch"], /Usage/],
    [["missing.spec.js"], /existing test file/],
    [[nested], /existing test file/],
    [["../workspace-other/file.spec.js"], /inside the workspace/],
    [["outside/file.spec.js"], /inside the workspace/],
    [[nested + "/order.integration.spec.ts"], /test:integration:scoped/],
    [[nested + "/order/integration.spec.ts"], /test:integration:scoped/],
    [
      ["libs/modules/shop/order/scenario.spec.tsx"],
      /test:scenario:issue.*moduleScenarios/,
    ],
    [
      ["apps/api/specs/scenario/startup/issue-7/order.scenario.spec.ts"],
      /test:scenario:issue -- startup 7/,
    ],
    [[excluded], /outside the unit selection/],
  ]) {
    const result = run(...args);
    assert.notEqual(result.status, 0, String(args));
    assert.match(result.stderr, message);
    assert.deepEqual(executed(), []);
  }
});
