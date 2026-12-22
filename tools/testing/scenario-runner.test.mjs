/**
 * BDD Suite: isolated scenario commands.
 * Given: private fixtures in two projects and controlled API and test processes.
 * When: a suite finishes, fails, hangs or is interrupted.
 * Then: the launcher reports the right result and leaves outside servers intact.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("./scenario-runner.mjs", import.meta.url));

// Run the same CLI in a disposable directory with no project credentials.
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "runner-test-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  function put(path, text) {
    const file = join(root, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text, { mode: 0o700 });
  }
  const base = "apps/api/specs/scenario/";
  put(base + "sps/issue-2/backend.scenario.spec.ts", "");
  put(base + "sps/issue-2/sub/ui.scenario.spec.tsx", "");
  put(base + "sps/issue-2/ignored.spec.ts", "");
  put(base + "sps/issue-2/cart/scenario.spec.ts", "");
  put(base + "sps/issue-2/cart/unit.spec.ts", "");
  put(base + "sps/issue-2/cart/integration.spec.ts", "");
  put(base + "sps/issue-2/sub/scenario.spec.tsx", "");
  put(base + "startup/issue-2/child.scenario.spec.ts", "");
  put("apps/api/.env", "RBAC_SECRET_KEY=from-api\n");
  put("apps/host/.env.local", "RBAC_SECRET_KEY=from-host\n");
  put(
    "bin/bun",
    `#!/usr/bin/env node
const fs = require("node:fs");
const env = process.env;
fs.writeFileSync(env.TRACE + ".api", String(process.pid));
if (env.FAIL_BOOT) process.exit(9);
const server = require("node:http").createServer((req,res)=>{
  fs.appendFileSync(env.TRACE, req.method + " " + req.url + "\\n");
  if (req.url === "/api/http-cache/clear") {
    res.statusCode = req.headers["x-rbac-secret-key"] === env.EXPECTED_KEY ? Number(env.CACHE_STATUS || 200) : 401;
    res.end("Never print this response");
  } else if (env.INVALID_LOGIN) res.end(env.RBAC_SUBJECT_IDENTITY_PASSWORD);
  else res.end(JSON.stringify({data:{jwt:"test"}}));
});
if (env.API_SERVICE_BIND_HOST !== "127.0.0.1") process.exit(91);
server.listen(Number(env.API_SERVICE_PORT), env.API_SERVICE_BIND_HOST, ()=>{
  fs.writeFileSync(process.argv[3],String(process.pid));
});`,
  );
  put(
    "node_modules/jest/bin/jest.js",
    `
const fs = require("node:fs");
const env = process.env;
const files = process.argv.slice(process.argv.indexOf("--runTestsByPath")+1);
const url = "http://127.0.0.1:" + env.API_SERVICE_PORT;
if (env.API_SERVICE_URL !== url || env.NEXT_PUBLIC_API_SERVICE_URL !== url) process.exit(90);
if (env.IGNORE) process.on("SIGTERM",()=>{});
fs.writeFileSync(env.TRACE + ".jest",String(process.pid));
fs.appendFileSync(env.TRACE, JSON.stringify({files, url, second:env.SCENARIO_SECOND_API_URL}) + "\\n");
if (env.REPORT || !env.HANG && !env.MISSING_REPORT) {
  const reported = env.PARTIAL_REPORT ? files.slice(0, 1) : [...files].reverse();
  fs.writeFileSync(process.argv[process.argv.indexOf("--outputFile")+1],JSON.stringify({
    testResults:reported.map(name=>({name})),success:!env.REPORT,numPassedTests:env.ALL_SKIPPED ? 0 : 1,
  }));
}
if (env.HANG) setInterval(()=>{},1000);
else process.exit(Number(env.RESULT || 0));`,
  );
  const trace = join(root, "events");
  function launch(env = {}, args = ["sps", "2"]) {
    const child = spawn(process.execPath, [runner, ...args], {
      cwd: root,
      env: {
        PATH: join(root, "bin") + ":" + process.env.PATH,
        TMPDIR: root,
        TRACE: trace,
        EXPECTED_KEY: "from-api",
        SCENARIO_API_PORT: "45160",
        SCENARIO_TIMEOUT_SECONDS: "25",
        ...env,
      },
    });
    let text = "";
    child.stdout.on("data", (chunk) => (text += chunk));
    child.stderr.on("data", (chunk) => (text += chunk));
    const done = once(child, "close").then(([code]) => {
      assert.deepEqual(
        readdirSync(root).filter((entry) => entry.startsWith("sps-scenario-")),
        [],
      );
      for (const suffix of [".api", ".jest"]) {
        if (existsSync(trace + suffix)) {
          const pid = Number(readFileSync(trace + suffix));
          assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
        }
      }
      return { code, text };
    });
    return { child, done };
  }
  return {
    root,
    put,
    base,
    launch,
    trace,
    events: () => readFileSync(trace, "utf8").trim().split("\n"),
  };
}

async function external(t, port = 0) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    res.end("ok");
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { port: server.address().port, requests, server };
}

test("missing settings are listed together before an API connection, without leaking a value", async (t) => {
  const f = fixture(t);
  const api = await external(t);
  f.put(
    f.base + "sps/issue-2/scenario.json",
    JSON.stringify({ requiredEnv: ["BUYER", "PASSWORD"] }),
  );
  const { code, text } = await f.launch({
    SCENARIO_REUSE_API: "1",
    SCENARIO_API_PORT: String(api.port),
    BUYER: " ",
    RBAC_SECRET_KEY: "private-value",
  }).done;
  assert.equal(code, 1);
  assert.match(text, /BUYER, PASSWORD/);
  assert.doesNotMatch(text, /private-value/);
  assert.deepEqual(api.requests, []);
  assert.equal(existsSync(f.trace + ".jest"), false);
  assert.equal(existsSync(f.trace + ".api"), false);
});

test("rejects empty or linked suites, invalid settings and traversal before starting children", async (t) => {
  const f = fixture(t);
  f.put(f.base + "sps/issue-3/other.ts", "");
  symlinkSync(join(f.root, f.base, "startup"), join(f.root, f.base, "linked"));
  f.put(f.base + "sps/issue-4/bad.scenario.spec.ts", "");
  f.put(
    f.base + "sps/issue-4/scenario.json",
    '{"requiredEnv":["invalid value"]}',
  );
  for (const [args, env] of [
    [["sps", "3"]],
    [["sps", "4"]],
    [["linked", "2"]],
    [["../startup", "2"]],
    [["sps", "2/../2"]],
    [undefined, { SCENARIO_TIMEOUT_SECONDS: "0" }],
    [undefined, { SCENARIO_TIMEOUT_SECONDS: "invalid" }],
    [undefined, { SCENARIO_API_PORT: "65536" }],
    [undefined, { SCENARIO_API_HOST: "example.test" }],
    [undefined, { RBAC_SECRET_KEY: "" }],
  ]) {
    const { code, text } = await f.launch(env, args).done;
    assert.equal(code, 1, text);
    assert.doesNotMatch(text, /invalid value/);
  }
  assert.equal(existsSync(f.trace + ".api"), false);
  assert.equal(existsSync(f.trace + ".jest"), false);
});

test("a private run skips another listener, selects only this project's files and logs in against its own API", async (t) => {
  const f = fixture(t);
  const foreign = await external(t);
  const { code, text } = await f.launch({
    SCENARIO_API_HOST: "localhost",
    SCENARIO_API_PORT: String(foreign.port),
    SCENARIO_ENSURE_SUBJECT: "1",
    RBAC_SUBJECT_IDENTITY_EMAIL: "buyer@example.test",
    RBAC_SUBJECT_IDENTITY_PASSWORD: "fixture",
    RBAC_SECRET_KEY: "from-process",
    EXPECTED_KEY: "from-process",
  }).done;
  assert.equal(code, 0, text);
  assert.deepEqual(foreign.requests, []);
  const [cache, login, run] = f.events();
  assert.equal(cache, "GET /api/http-cache/clear");
  assert.match(login, /^POST .*authentication$/);
  const { files, url } = JSON.parse(run);
  assert.deepEqual(
    files.map((path) => path.split(f.base).at(-1)),
    [
      "sps/issue-2/backend.scenario.spec.ts",
      "sps/issue-2/cart/scenario.spec.ts",
      "sps/issue-2/sub/scenario.spec.tsx",
      "sps/issue-2/sub/ui.scenario.spec.tsx",
    ],
  );
  await external(t, Number(new URL(url).port));
});

test("an issue can run a scenario beside its controller without selecting it for another project", async (t) => {
  const f = fixture(t);
  const local =
    "libs/modules/shop/backend/controller/checkout/scenario.spec.ts";
  f.put(local, "");
  f.put("libs/modules/shop/backend/controller/refund/scenario.spec.ts", "");
  f.put(
    f.base + "sps/issue-2/scenario.json",
    JSON.stringify({
      requiredEnv: ["BUYER"],
      moduleScenarios: [local],
    }),
  );
  const missing = await f.launch().done;
  assert.equal(missing.code, 1);
  assert.match(missing.text, /BUYER/);
  assert.equal(existsSync(f.trace + ".api"), false);

  const first = await f.launch({ BUYER: "buyer" }).done;
  assert.equal(first.code, 0, first.text);
  const other = await f.launch({}, ["startup", "2"]).done;
  assert.equal(other.code, 0, other.text);
  const [, run, , startup] = f.events();
  const { files } = JSON.parse(run);
  assert.equal(files.length, 5);
  assert.equal(files.filter((file) => file.endsWith(local)).length, 1);
  assert.deepEqual(
    JSON.parse(startup).files.map((file) => file.split(f.base).at(-1)),
    ["startup/issue-2/child.scenario.spec.ts"],
  );
});

test("rejects links, missing modules, duplicate paths and non-scenarios before starting an API", async (t) => {
  const f = fixture(t);
  const folder = "libs/modules/shop/checkout/";
  const local = folder + "scenario.spec.ts";
  f.put(local, "");
  f.put(folder + "unit.spec.ts", "");
  symlinkSync(
    join(f.root, folder),
    join(f.root, "libs/modules/linked"),
    "junction",
  );
  for (const files of [
    [folder + "unit.spec.ts"],
    ["libs/modules/linked/scenario.spec.ts"],
    ["libs/modules/other/scenario.spec.ts"],
    [folder + "../checkout/scenario.spec.ts"],
    [local, local],
  ]) {
    f.put(
      f.base + "sps/issue-2/scenario.json",
      JSON.stringify({ moduleScenarios: files }),
    );
    const result = await f.launch().done;
    assert.equal(result.code, 1, result.text);
    assert.match(result.text, /scenario\.json|scenario directory/);
  }
  assert.equal(existsSync(f.trace + ".api"), false);
  assert.equal(existsSync(f.trace + ".jest"), false);
});

test("a failed account check stops before Jest and keeps the response private", async (t) => {
  const f = fixture(t);
  const { code, text } = await f.launch({
    SCENARIO_ENSURE_SUBJECT: "1",
    RBAC_SUBJECT_IDENTITY_EMAIL: "buyer@example.test",
    RBAC_SUBJECT_IDENTITY_PASSWORD: "private-value",
    INVALID_LOGIN: "1",
  }).done;
  assert.equal(code, 1);
  assert.match(text, /login failed/);
  assert.doesNotMatch(text, /private-value|buyer@example/);
  assert.equal(existsSync(f.trace + ".jest"), false);
});

test("external mode leaves both APIs running and preserves a nonzero Jest exit", async (t) => {
  const f = fixture(t);
  const primary = await external(t),
    secondary = await external(t);
  const second = "http://127.0.0.1:" + secondary.port;
  const { code, text } = await f.launch(
    {
      SCENARIO_API_PORT: String(primary.port),
      SCENARIO_REUSE_API: "1",
      SCENARIO_SECOND_API_URL: second,
      RESULT: "17",
    },
    ["startup", "2"],
  ).done;
  assert.equal(code, 17, text);
  assert.equal(existsSync(f.trace + ".api"), false);
  const run = JSON.parse(f.events()[0]);
  assert.equal(run.second, second);
  assert.equal(run.files.length, 1);
  assert.match(run.files[0], /startup\/issue-2\/child/);
  assert.equal((await fetch(run.url)).status, 200);
  assert.equal((await fetch(second)).status, 200);
});

test("a zero exit without any passing tests is an error", async (t) => {
  const f = fixture(t);
  for (const env of [{ MISSING_REPORT: "1" }, { ALL_SKIPPED: "1" }]) {
    const { code, text } = await f.launch(env).done;
    assert.equal(code, 1);
    assert.match(text, /report.*passed tests/);
  }
});

test("a passing report that omits a selected file is an error", async (t) => {
  const f = fixture(t);
  const { code, text } = await f.launch({ PARTIAL_REPORT: "1" }).done;
  assert.equal(code, 1);
  assert.match(text, /report.*selected scenario files/i);
  assert.match(text, /sub\/ui\.scenario\.spec\.tsx/);
});

test("a missing external API never starts a replacement", async (t) => {
  const f = fixture(t);
  const api = await external(t);
  await new Promise((resolve) => api.server.close(resolve));
  const result = await f.launch({
    SCENARIO_REUSE_API: "1",
    SCENARIO_API_PORT: String(api.port),
  }).done;
  assert.equal(result.code, 1);
  assert.match(result.text, /HTTP cache preflight failed/);
  assert.doesNotMatch(result.text, /http:\/\/127\.0\.0\.1|from-api/);
  assert.equal(existsSync(f.trace + ".api"), false);
});

test("API boot failure and a refused cache clear leave no workers or secret response text", async (t) => {
  const f = fixture(t);
  assert.equal((await f.launch({ FAIL_BOOT: "1" }).done).code, 1);
  const { code, text } = await f.launch({ CACHE_STATUS: "403" }).done;
  assert.equal(code, 1);
  assert.match(text, /403.*RBAC_SECRET_KEY/);
  assert.doesNotMatch(text, /Never print/);
  assert.equal(existsSync(f.trace + ".jest"), false);
});

for (const [signal, expected] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
]) {
  test(signal + " stops the private API and Jest", async (t) => {
    const f = fixture(t);
    const { child, done } = f.launch({ HANG: "1" });
    for (let i = 0; i < 200 && !existsSync(f.trace + ".jest"); i++)
      await delay(25);
    child.kill(signal);
    assert.equal((await done).code, expected);
    assert.equal(existsSync(f.trace + ".jest"), true);
  });
}

test("a timed-out Jest ignoring SIGTERM is killed after the grace period", async (t) => {
  const f = fixture(t);
  const start = Date.now();
  assert.equal(
    (
      await f.launch({ SCENARIO_TIMEOUT_SECONDS: "1", HANG: "1", IGNORE: "1" })
        .done
    ).code,
    124,
  );
  assert.equal(existsSync(f.trace + ".jest"), true);
  assert.ok(Date.now() - start < 8500);
});

test("an open handle after a completed failure report has a bounded wait", async (t) => {
  const f = fixture(t);
  const started = Date.now();
  const { code, text } = await f.launch({ HANG: "1", REPORT: "1" }).done;
  assert.equal(code, 124, text);
  assert.match(text, /report/);
  assert.ok(Date.now() - started < 20000);
});
