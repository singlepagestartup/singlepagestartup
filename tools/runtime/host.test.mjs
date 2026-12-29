/**
 * BDD Suite: Host process environment.
 *
 * Given the environment inherited by the Host launcher
 * When it starts development, builds or serves the app
 * Then Next.js telemetry stays disabled and Node uses the Host SSR settings.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { hostEnvironment } from "./host.mjs";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants.js";
import makeHostConfig from "../../apps/host/next.config.js";

test("Host builds without credentials and requires a revalidation secret when serving pages", () => {
  const name = "HOST_SERVICE_REVALIDATION_SECRET";
  const original = process.env[name];
  try {
    delete process.env[name];
    assert.ok(makeHostConfig(PHASE_PRODUCTION_BUILD).webpack);
    for (const phase of [PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER]) {
      for (const value of [undefined, "  ", "X".repeat(64)]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
        assert.throws(
          () => makeHostConfig(phase),
          /HOST_SERVICE_REVALIDATION_SECRET/,
        );
      }
      process.env[name] = "test-host-revalidation";
      assert.ok(makeHostConfig(phase).webpack);
    }
  } finally {
    if (original === undefined) delete process.env[name];
    else process.env[name] = original;
  }
});

test("Host opts out of Next.js usage telemetry before the CLI starts", () => {
  for (const mode of ["dev", "build", "start"]) {
    const environment = hostEnvironment({ NEXT_TELEMETRY_DISABLED: "" }, mode);
    assert.equal(environment.NEXT_TELEMETRY_DISABLED, "1");
  }
});

test("Host SSR has no browser storage and retains the configured heap limit", () => {
  const environment = hostEnvironment({
    ...process.env,
    NODE_OPTIONS: "--max-old-space-size=256",
    SPS_HOST_DIST_DIR: ".next-preview",
  });
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import {getHeapStatistics} from "node:v8"; console.log(JSON.stringify({storage:typeof globalThis.localStorage,heap:getHeapStatistics().heap_size_limit}));',
    ],
    { env: environment, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.equal(value.storage, "undefined");
  assert.ok(value.heap >= 256 * 1024 * 1024);
  assert.ok(value.heap < 1024 * 1024 * 1024);
  assert.equal(environment.SPS_HOST_DIST_DIR, ".next-preview");
});

test("Host starts with SSR-compatible storage when NODE_OPTIONS is absent", () => {
  const environment = hostEnvironment({});
  const result = spawnSync(
    process.execPath,
    ["-e", "console.log(typeof localStorage)"],
    {
      env: environment,
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "undefined");
});

test("Host builds have an 8 GiB heap default and preserve explicit limits", () => {
  assert.match(
    hostEnvironment({}, "build").NODE_OPTIONS,
    /--max-old-space-size=8192/,
  );
  for (const limit of [
    "--max-old-space-size=16384",
    "--max_old_space_size=4096",
  ]) {
    const environment = hostEnvironment({ NODE_OPTIONS: limit }, "build");
    assert.equal(
      environment.NODE_OPTIONS,
      `${limit} --no-experimental-webstorage`,
    );
  }
  assert.doesNotMatch(hostEnvironment({}).NODE_OPTIONS, /--max-old-space-size/);
});
