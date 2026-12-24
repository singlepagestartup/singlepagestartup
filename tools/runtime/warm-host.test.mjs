import assert from "node:assert/strict";
import test from "node:test";
import { warmHost } from "./warm-host.mjs";

const environment = {
  API_SERVICE_URL: "http://api:4000",
  RBAC_SECRET_KEY: "test-operator",
  NEXT_DEPLOYMENT_ID: "new",
};
const release = (id = "new") =>
  new Response(null, { headers: { "X-SPS-Deployment": id } });
const wait = async () => {};

test("a replacement waits for its own listener, the new Host service and a healthy API before one operator POST", async () => {
  const calls = [];
  let previous = true;
  let migrating = true;
  const result = await warmHost(
    environment,
    async (url, options) => {
      calls.push(String(url));
      assert.equal(options.redirect, "error");
      assert.ok(options.signal instanceof AbortSignal);
      if (options.method === "POST") {
        assert.equal(
          String(url),
          "http://api:4000/api/agent/agents/host-module-page-cache",
        );
        assert.deepEqual(options.headers, {
          "X-RBAC-SECRET-KEY": environment.RBAC_SECRET_KEY,
        });
        return Response.json({ data: { ok: true } });
      }
      assert.deepEqual(options.headers, {
        "X-SPS-Deployment-Probe": "1",
        "Cache-Control": "no-store",
      });
      if (calls.length === 1) throw Error("starting");
      if (String(url) === "http://host:3000/robots.txt" && previous) {
        previous = false;
        return release("old");
      }
      if (
        String(url) === "http://api:4000/api/rbac/subjects/authentication/me" &&
        migrating
      ) {
        migrating = false;
        return new Response(null, { status: 503 });
      }
      return release();
    },
    wait,
  );
  assert.equal(result, "finished");
  assert.deepEqual(
    calls.map((url) => new URL(url).hostname),
    [
      "127.0.0.1",
      "127.0.0.1",
      "host",
      "127.0.0.1",
      "host",
      "api",
      "127.0.0.1",
      "host",
      "api",
      "api",
    ],
  );
});

test("a long API seed still lets the replacement warm its pages once", async () => {
  let probes = 0;
  let runs = 0;
  const result = await warmHost(
    environment,
    async (url, options) => {
      if (options.method === "POST") {
        runs++;
        return Response.json({ data: { ok: true } });
      }
      if (new URL(url).hostname === "api" && ++probes <= 270) {
        return release("old");
      }
      return release();
    },
    wait,
  );
  assert.equal(result, "finished");
  assert.equal(runs, 1);
});

test("incomplete configuration and an old release never trigger an Agent run", async () => {
  const methods = [];
  const request = async (url, options) => {
    methods.push(options.method);
    return release("old");
  };
  for (const key of Object.keys(environment)) {
    assert.equal(
      await warmHost({ ...environment, [key]: "" }, request, wait),
      "skipped",
    );
  }
  assert.equal(methods.length, 0);
  assert.equal(await warmHost(environment, request, wait), "readiness-timeout");
  assert.ok(methods.length && methods.every((method) => method === "GET"));
});

test("a busy Agent defers the release crawl until it can start", async () => {
  let attempts = 0;
  const result = await warmHost(
    environment,
    async (_url, options) => {
      if (options.method === "GET") return release();
      if (++attempts === 1)
        return Response.json({ data: { stopped: "running" } }, { status: 409 });
      return Response.json({ data: { ok: true } });
    },
    wait,
  );
  assert.equal(result, "finished");
  assert.equal(attempts, 2);
});

test("a failed or interrupted POST is reported without starting another crawl", async () => {
  for (const result of ["agent-http-502", "lost", "incomplete"]) {
    let count = 0;
    const run = warmHost(
      environment,
      async (url, options) => {
        if (options.method === "GET") return release();
        count++;
        if (result === "lost") throw Error("lost");
        if (result === "incomplete")
          return Response.json({ data: { ok: false } });
        return new Response(null, { status: 502 });
      },
      wait,
    );
    if (result === "lost") await assert.rejects(run, /lost/);
    else assert.equal(await run, result);
    assert.equal(count, 1);
  }
});

test("a timeout while waiting for Agent is reported without replaying the crawl", async () => {
  let posts = 0;
  let dispatcher;
  const result = await warmHost(
    environment,
    async (_url, options) => {
      if (options.method === "GET") {
        assert.equal(options.dispatcher, undefined);
        return release();
      }
      posts++;
      dispatcher = options.dispatcher;
      assert.equal(dispatcher.closed, false);
      throw new TypeError("fetch failed", {
        cause: { code: "UND_ERR_HEADERS_TIMEOUT" },
      });
    },
    wait,
  );
  assert.equal(result, "agent-timeout");
  assert.equal(posts, 1);
  assert.equal(dispatcher.destroyed, true);
});

test("an older API still serving the health check cannot start the crawl", async () => {
  const methods = [];
  const result = await warmHost(
    environment,
    async (url, options) => {
      methods.push(options.method);
      return release(new URL(url).hostname === "api" ? "old" : "new");
    },
    wait,
  );
  assert.equal(result, "readiness-timeout");
  assert.ok(methods.every((method) => method === "GET"));
});
