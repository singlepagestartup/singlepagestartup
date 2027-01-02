/**
 * BDD Suite: MCP OAuth and runtime composition
 * Given test OAuth clients and a loopback RBAC API
 * When clients connect to the actual HTTP and stdio entrypoints
 * Then they discover their configured catalog and execute authorized SDK operations
 *
 * Run with MCP_TEST_REDIS_PORT set to an isolated Redis instance:
 * bun test --no-env-file --timeout 30000 tools/dev/mcp-auth.test.ts
 * Uses real MCP HTTP, Redis and SDK calls to a loopback RBAC fixture.
 * No project data or credentials are used.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import jwt from "jsonwebtoken";
import Redis from "ioredis";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

const redisPort = Number(process.env.MCP_TEST_REDIS_PORT);

if (!Number.isSafeInteger(redisPort) || redisPort <= 0) {
  throw new Error(
    "MCP_TEST_REDIS_PORT must name an isolated test Redis instance",
  );
}

const secret = randomBytes(32).toString("hex");
const subjectId = randomUUID();
const refreshTokens = new Set<string>();
const revokedAccessTokens = new Set<string>();
let refreshCalls = 0;
let sinkHits = 0;
let apiSawOperatorKey = false;
let currentSubjectReads = 0;
let fixtureAccessLifetime = 3;
const lifecycleCollections = [
  { kind: "model", name: "article", route: "/api/blog/articles" },
  {
    kind: "relation",
    name: "categories-to-articles",
    route: "/api/blog/categories-to-articles",
  },
] as const;
const records = new Map<string, { id: string; deletedAt: string | null }>();
let forbiddenOperation:
  "deleted" | "delete" | "restore" | "destroy" | undefined;
const sink = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch() {
    sinkHits += 1;
    return new Response("unexpected forwarded request");
  },
});
const rbac = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(request) {
    const path = new URL(request.url).pathname;

    if (path.startsWith("/redirect/")) {
      return Response.redirect(sink.url.href, Number(path.split("/").pop()));
    }

    if (request.headers.has("x-rbac-secret-key")) {
      apiSawOperatorKey = true;
    }

    const collection = lifecycleCollections.find(
      ({ route }) => path === route || path.startsWith(route + "/"),
    );
    if (collection) {
      const token = request.headers
        .get("authorization")
        ?.slice("Bearer ".length);
      const payload = token && jwt.verify(token, secret);
      if (
        !payload ||
        typeof payload !== "object" ||
        payload.subject?.id !== subjectId ||
        request.headers.has("x-rbac-secret-key")
      ) {
        return Response.json(
          { message: "Permission error. Subject only" },
          { status: 403 },
        );
      }
      const parts = path.slice(collection.route.length + 1).split("/");
      const only = parts[0] === "trash";
      const [id, suffix] = only ? parts.slice(1) : parts;
      const action =
        only && request.method === "DELETE" && !suffix ? "destroy" : suffix;
      const operation =
        request.method === "GET"
          ? only
            ? "deleted"
            : "read"
          : action || "delete";
      if (operation === forbiddenOperation) {
        return Response.json(
          { message: "Permission error. Fixture denied " + operation },
          { status: 403 },
        );
      }
      if (request.method === "GET" && (!id || id === "count")) {
        const rows = [...records.entries()].filter(
          ([key, row]) =>
            key.startsWith(collection.route + "/") &&
            Boolean(row.deletedAt) === only,
        );
        return Response.json(
          id === "count"
            ? { data: rows.length }
            : {
                metadataOnly: true,
                data: rows.map(([, row]) => ({ id: row.id })),
              },
        );
      }
      const key = collection.route + "/" + id;
      const record = records.get(key);
      if (
        !record ||
        (request.method === "GET" && only !== Boolean(record.deletedAt))
      ) {
        return Response.json(
          { message: "Not Found error. Missing record" },
          { status: 404 },
        );
      }
      if (request.method === "GET" && !action) {
        return Response.json({ data: record });
      }
      if (
        request.method === "DELETE" &&
        !only &&
        !action &&
        !record.deletedAt
      ) {
        record.deletedAt = "2026-03-16T02:03:04.456Z";
        return Response.json({ data: record });
      }
      if (only && action && record.deletedAt) {
        const body = (await request.json()) as {
          deletedAt?: string;
          confirm?: boolean;
        };
        if (body.deletedAt === record.deletedAt) {
          if (request.method === "POST" && action === "restore") {
            record.deletedAt = null;
            return Response.json({ data: record });
          }
          if (
            request.method === "DELETE" &&
            action === "destroy" &&
            body.confirm === true
          ) {
            records.delete(key);
            return Response.json({ data: { id, destroyed: true } });
          }
        }
      }
      return Response.json(
        { message: "Conflict error. Wrong operation or version" },
        { status: 409 },
      );
    }

    if (path.endsWith("/authentication/me")) {
      const token = request.headers
        .get("authorization")
        ?.slice("Bearer ".length);
      const payload =
        token && !revokedAccessTokens.has(token) && jwt.verify(token, secret);
      if (
        !payload ||
        typeof payload !== "object" ||
        payload.subject?.id !== subjectId
      ) {
        return Response.json({ data: null }, { status: 401 });
      }
      if (request.headers.get("x-mcp-fixture-read") === "current-subject") {
        currentSubjectReads += 1;
      }
      return Response.json({ data: { id: subjectId, authenticated: true } });
    }

    const form = await request.formData();
    const data = JSON.parse(String(form.get("data")));

    if (path.endsWith("/authentication/refresh")) {
      refreshCalls += 1;

      if (!refreshTokens.delete(data.refresh)) {
        return Response.json(
          { message: "Authentication error. Invalid refresh" },
          { status: 401 },
        );
      }

      jwt.verify(data.refresh, secret);
    } else if (!path.endsWith("/email-and-password/authentication")) {
      return new Response(null, { status: 404 });
    }

    const access = jwt.sign({ subject: { id: subjectId } }, secret, {
      expiresIn: fixtureAccessLifetime,
      jwtid: randomUUID(),
    });
    const refresh = jwt.sign({ subject: { id: subjectId } }, secret, {
      expiresIn: 20,
      jwtid: randomUUID(),
    });
    refreshTokens.add(refresh);
    return Response.json({ data: { jwt: access, refresh } });
  },
});
const probe = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: () => new Response(),
});
const port = probe.port!;
probe.stop(true);
const base = `http://127.0.0.1:${port}`;
const redis = new Redis({ host: "127.0.0.1", port: redisPort });
function startupPreload(startup: "empty" | "runtime") {
  return resolve("tools/dev/mcp-auth", `${startup}-startup.ts`);
}

function startMcp(startup: "empty" | "runtime" = "empty") {
  fixtureAccessLifetime = startup === "runtime" ? 60 : 3;
  const mcpProcess = spawn(
    process.execPath,
    ["--no-env-file", "--preload", startupPreload(startup), "http.ts"],
    {
      cwd: resolve("apps/mcp"),
      env: {
        ...process.env,
        NODE_ENV: "production",
        API_SERVICE_URL: rbac.url.origin,
        MCP_SERVICE_PUBLIC_BASE_URL: base,
        MCP_SERVICE_PUBLIC_URL: `${base}/mcp`,
        MCP_SERVICE_HTTP_HOST: "127.0.0.1",
        MCP_SERVICE_HTTP_PORT: String(port),
        MCP_SERVICE_AUTH_REQUIRED: "true",
        MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK: "false",
        MCP_SERVICE_OAUTH_STORE: "redis",
        KV_PROVIDER: "redis",
        KV_HOST: "127.0.0.1",
        KV_PORT: String(redisPort),
        KV_PASSWORD: "",
        RBAC_JWT_SECRET: secret,
        RBAC_SECRET_KEY: secret,
        MCP_SERVICE_OAUTH_JWT_SECRET: secret,
        MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET: secret,
        RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: String(fixtureAccessLifetime),
        RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS: "20",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  mcpProcess.stdout.on("data", (chunk) => {
    childLog += String(chunk);
  });
  mcpProcess.stderr.on("data", (chunk) => {
    childLog += String(chunk);
  });
  return mcpProcess;
}

let childLog = "";
let child = startMcp();

async function waitForMcp() {
  const deadline = Date.now() + 15000;
  let ready = false;

  while (!ready && Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`MCP startup failed: ${childLog}`);
    }

    try {
      ready = (await fetch(`${base}/.well-known/oauth-protected-resource/mcp`))
        .ok;
    } catch {
      await Bun.sleep(100);
    }
  }

  expect(ready).toBe(true);
}

async function stopMcp() {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await exited;
  }
}

beforeAll(waitForMcp);

afterAll(async () => {
  await stopMcp();
  redis.disconnect();
  rbac.stop(true);
  sink.stop(true);
});

async function tokenRequest(fields: Record<string, string>) {
  return fetch(`${base}/oauth/token`, {
    method: "POST",
    body: new URLSearchParams(fields),
  });
}

async function registerClient(callback: string) {
  const response = await fetch(`${base}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ redirect_uris: [callback] }),
  });
  expect(response.status).toBe(201);
  const { client_id: clientId } = await response.json();
  const ttl = await redis.ttl(`mcp:oauth:client:${clientId}`);
  expect(ttl).toBeGreaterThan(86000);
  expect(ttl).toBeLessThanOrEqual(86400);
  return clientId as string;
}

interface ISignInOptions {
  clientId?: string;
  callback?: string;
}

async function signIn(options: ISignInOptions = {}) {
  const callback = options.callback ?? "http://127.0.0.1:53316/callback";
  const clientId = options.clientId ?? (await registerClient(callback));
  const verifier = randomBytes(32).toString("base64url");
  const challenge = new Bun.CryptoHasher("sha256")
    .update(verifier)
    .digest("base64url");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: callback,
    code_challenge: challenge,
    code_challenge_method: "S256",
    scope: "mcp:content",
  });
  const consent = await fetch(`${base}/oauth/authorize?${params}`);
  const html = await consent.text();
  expect(html).toContain("your role permits it");
  expect(html).not.toContain("allow_delete");
  params.set("consent", "approve");
  params.set("email", "fixture@example.com");
  params.set("password", "synthetic-password");
  const authorization = await fetch(`${base}/oauth/authorize`, {
    method: "POST",
    body: params,
    redirect: "manual",
  });
  expect(authorization.status).toBe(302);
  const code = new URL(authorization.headers.get("location")!).searchParams.get(
    "code",
  )!;
  const request = {
    grant_type: "authorization_code",
    client_id: clientId,
    redirect_uri: callback,
    code,
    code_verifier: verifier,
  };
  const responses = await Promise.all([
    tokenRequest(request),
    tokenRequest(request),
  ]);
  expect(responses.map((response) => response.status).sort()).toEqual([
    200, 400,
  ]);
  const successful = responses.find((response) => response.status === 200)!;
  return { clientId, tokens: await successful.json() };
}

async function initialize(token: string) {
  return fetch(`${base}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "auth-review", version: "1" },
      },
    }),
  });
}

test("MCP renews expired access through RBAC, rotates once in Redis and keeps RBAC lifetimes", async () => {
  const { clientId, tokens } = await signIn();
  expect(tokens.scope).toBe("mcp:content");
  expect(tokens.expires_in).toBeLessThanOrEqual(3);
  expect((await initialize(tokens.access_token)).status).toBe(200);
  const accessId = (jwt.decode(tokens.access_token) as jwt.JwtPayload).jti!;
  const saved = JSON.parse((await redis.get(`mcp:oauth:access:${accessId}`))!);
  expect(saved.rbacSubjectId).toBe(subjectId);
  expect(saved.rbacSubjectRefreshJwt).toBeUndefined();
  expect(
    await redis.ttl(`mcp:oauth:refresh:${tokens.refresh_token}`),
  ).toBeLessThanOrEqual(20);
  expect(await redis.ttl(`mcp:oauth:client:${clientId}`)).toBe(-1);
  const oldRefresh = JSON.parse(
    (await redis.get(`mcp:oauth:refresh:${tokens.refresh_token}`))!,
  );
  expect(oldRefresh.rbacSubjectRefreshJwt).toBeTruthy();
  await Bun.sleep(3200);
  expect((await initialize(tokens.access_token)).status).toBe(401);
  const request = {
    grant_type: "refresh_token",
    client_id: clientId,
    refresh_token: tokens.refresh_token,
  };
  const results = await Promise.all([
    tokenRequest(request),
    tokenRequest(request),
  ]);
  expect(results.map((response) => response.status).sort()).toEqual([200, 400]);
  const renewed = await results
    .find((response) => response.status === 200)!
    .json();
  expect(renewed.refresh_token).not.toBe(tokens.refresh_token);
  expect((await initialize(renewed.access_token)).status).toBe(200);
  expect(refreshCalls).toBe(1);
  expect(apiSawOperatorKey).toBe(false);
  expect(
    await redis.get(`mcp:oauth:refresh:${tokens.refresh_token}`),
  ).toBeNull();
  const renewedId = (jwt.decode(renewed.access_token) as jwt.JwtPayload).jti!;
  const savedRenewed = JSON.parse(
    (await redis.get(`mcp:oauth:access:${renewedId}`))!,
  );
  expect(savedRenewed.rbacSubjectAuthenticationJwt).not.toBe(
    saved.rbacSubjectAuthenticationJwt,
  );
});

test("an internal MCP session stops accepting tools when the sending subject logs out", async () => {
  const token = jwt.sign(
    { subject: { id: subjectId }, type: "access" },
    secret,
    {
      expiresIn: 60,
      jwtid: randomUUID(),
    },
  );
  const exchange = () =>
    fetch(`${base}/internal/rbac-subject-token-exchange`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-mcp-internal-token-exchange-secret": secret,
      },
      body: JSON.stringify({ subject_token: token }),
    });
  const issued = await exchange();
  expect(issued.status).toBe(200);
  const { access_token } = await issued.json();
  const client = new Client({ name: "sender-session-check", version: "1" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${access_token}` } },
      }),
    );
    expect((await client.listTools()).tools.length).toBeGreaterThan(0);
    revokedAccessTokens.add(token);
    await expect(
      client.callTool({ name: "project-guide", arguments: {} }),
    ).rejects.toThrow();
    expect((await exchange()).status).toBe(401);
    expect(apiSawOperatorKey).toBe(false);
  } finally {
    await client.close();
  }
});

test("a connector signs in again with its existing client after session expiry and MCP restart", async () => {
  const callback = "http://localhost:41001/callback?source=cli";
  const { clientId, tokens } = await signIn({ callback });
  const expireAt = Number(
    (jwt.decode(tokens.access_token) as jwt.JwtPayload).exp,
  );
  expect(expireAt).toBeGreaterThan(0);
  await Bun.sleep(20500);
  expect((await initialize(tokens.access_token)).status).toBe(401);
  const expiredRefresh = await tokenRequest({
    grant_type: "refresh_token",
    client_id: clientId,
    refresh_token: tokens.refresh_token,
  });
  expect(expiredRefresh.status).toBe(400);
  expect(await expiredRefresh.json()).toMatchObject({ error: "invalid_grant" });
  expect(await redis.ttl(`mcp:oauth:client:${clientId}`)).toBe(-1);
  await stopMcp();
  child = startMcp();
  await waitForMcp();
  const renewed = await signIn({
    clientId,
    callback: "http://localhost:41002/callback?source=cli",
  });
  expect(renewed.clientId).toBe(clientId);
  expect((await initialize(renewed.tokens.access_token)).status).toBe(200);
});

test("hosted callbacks and the SDK discover annotated tools and execute reads", async () => {
  for (const callback of [
    "https://chatgpt.com/connector_platform_oauth_redirect",
    "https://chatgpt.com/connector/oauth/test-callback",
    "https://claude.ai/api/mcp/auth_callback",
  ]) {
    const { tokens } = await signIn({ callback });
    const client = new Client({ name: "compatibility-check", version: "1" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`${base}/mcp`),
      {
        requestInit: {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        },
      },
    );
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map(({ name }) => name)).toEqual(
        expect.arrayContaining([
          "sdk-methods",
          "sdk-call",
          "model-record-restore",
          "model-record-destroy-preview",
          "model-record-destroy-apply",
          "relation-record-restore",
          "relation-record-destroy-preview",
          "relation-record-destroy-apply",
        ]),
      );
      for (const tool of tools) {
        expect(typeof tool.annotations?.readOnlyHint).toBe("boolean");
        expect(typeof tool.annotations?.destructiveHint).toBe("boolean");
        expect(typeof tool.annotations?.openWorldHint).toBe("boolean");
      }
      const guide = await client.callTool({
        name: "project-guide",
        arguments: {},
      });
      expect(guide.isError).not.toBe(true);
      const modules = await client.callTool({
        name: "module-list",
        arguments: {},
      });
      expect(modules.isError).not.toBe(true);
      const method = "rbac.subject.authenticationMe";
      expect(
        await callFixture(client, "sdk-methods", { query: method }),
      ).toMatchObject({
        ok: true,
        data: { method, tool: "sdk-call" },
      });
      expect(
        await callFixture(client, "sdk-call", { method, dryRun: false }),
      ).toMatchObject({
        ok: true,
        data: { id: subjectId, authenticated: true },
      });
    } finally {
      await client.close();
    }
  }
});

async function callFixture(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
  callerJwt?: string,
) {
  const result = CallToolResultSchema.parse(
    await client.callTool({
      name,
      arguments: args,
      ...(callerJwt ? { _meta: { jwt: callerJwt } } : {}),
    }),
  );
  expect(result.isError).not.toBe(true);
  const content = result.content[0];
  if (content.type !== "text") throw new Error("Expected text result");
  return JSON.parse(content.text);
}

async function discoverFixture(client: Client) {
  const { tools } = await client.listTools();
  const toolNames = tools.map(({ name }) => name);
  for (const name of [
    "fixture-echo",
    "fixture-counter",
    "fixture-current-subject",
    "sdk-methods",
    "sdk-call",
    "project-guide",
    "module-list",
    ...lifecycleCollections.flatMap(({ kind }) =>
      [
        "find",
        "count",
        "get",
        "restore",
        "delete-preview",
        "delete-apply",
        "destroy-preview",
        "destroy-apply",
      ].map((operation) => kind + "-record-" + operation),
    ),
    "page-preview",
  ]) {
    expect(toolNames.filter((key) => key === name)).toHaveLength(1);
  }
  expect(tools.find(({ name }) => name === "project-guide")?.description).toBe(
    "Startup fixture project guide",
  );
  expect(client.getInstructions()).toContain(
    "Startup runtime fixture instructions",
  );
  expect(client.getInstructions()).toContain(
    "READ -> IMPACT CHECK -> DRY-RUN -> COMMIT",
  );
  expect(
    await callFixture(client, "fixture-echo", { value: "runtime" }),
  ).toMatchObject({
    data: "runtime",
  });
  return toolNames;
}

// Use real clients and the server SDK. The loopback API controls only the
// record states and the response to a grant being revoked between requests.
async function exerciseDeletedRecords(client: Client, callerJwt?: string) {
  for (const { kind, name, route } of lifecycleCollections) {
    const id = randomUUID();
    const key = route + "/" + id;
    const deletedAt = "2026-03-15T02:03:04.456Z";
    records.set(key, { id, deletedAt });
    const target = { module: "blog", [kind]: name };
    const invoke = (operation: string, args: Record<string, unknown> = {}) =>
      callFixture(
        client,
        kind + "-record-" + operation,
        {
          ...target,
          ...(!["find", "count"].includes(operation) ? { id } : {}),
          ...args,
        },
        callerJwt,
      );
    async function denied(
      operation: NonNullable<typeof forbiddenOperation>,
      call: () => Promise<unknown>,
    ) {
      forbiddenOperation = operation;
      try {
        expect(await call()).toMatchObject({
          ok: false,
          error: {
            message: expect.stringContaining("Fixture denied " + operation),
          },
        });
      } finally {
        forbiddenOperation = undefined;
      }
    }
    try {
      const only = { deleted: "only" };
      expect(await invoke("count")).toMatchObject({ ok: true, data: 0 });
      expect(await invoke("find")).toMatchObject({ ok: true, data: [] });
      expect(await invoke("get")).toMatchObject({ ok: false });
      await denied("deleted", () => invoke("get", only));
      expect(await invoke("count", only)).toMatchObject({ ok: true, data: 1 });
      expect(await invoke("find", only)).toMatchObject({
        ok: true,
        data: [{ id, deletedAt }],
      });
      const read = await invoke("get", only);
      expect(read).toMatchObject({ ok: true, data: { id, deletedAt } });
      const restore = () =>
        invoke("restore", { deletedAt: read.data.deletedAt });
      await denied("restore", restore);
      expect(records.get(key)?.deletedAt).toBe(deletedAt);
      expect(await restore()).toMatchObject({
        ok: true,
        data: { id, deletedAt: null },
      });
      expect(await invoke("get")).toMatchObject({
        ok: true,
        data: { id, deletedAt: null },
      });
      const soft = await invoke("delete-preview");
      const remove = () =>
        invoke("delete-apply", {
          confirm: true,
          confirmationToken: soft.data.confirmationToken,
        });
      await denied("delete", remove);
      expect(records.get(key)?.deletedAt).toBeNull();
      expect(await remove()).toMatchObject({ ok: true, data: { id } });
      expect(await invoke("get")).toMatchObject({ ok: false });
      const preview = await invoke("destroy-preview");
      expect(preview.data.deletedAt).toBe(records.get(key)?.deletedAt);
      expect(preview.data.deletedAt).not.toBe(deletedAt);
      const apply = {
        deletedAt: preview.data.deletedAt,
        confirmationToken: preview.data.confirmationToken,
        confirm: true,
      };
      expect(
        await invoke("destroy-apply", { ...apply, deletedAt }),
      ).toMatchObject({ ok: false });
      expect(
        await invoke("destroy-apply", {
          ...apply,
          confirmationToken: soft.data.confirmationToken,
        }),
      ).toMatchObject({ ok: false });
      await denied("destroy", () => invoke("destroy-apply", apply));
      expect(records.get(key)?.deletedAt).toBe(preview.data.deletedAt);
      expect(await invoke("destroy-apply", apply)).toMatchObject({
        ok: true,
        data: { id, destroyed: true },
      });
      expect(records.has(key)).toBe(false);
      expect(await invoke("count", only)).toMatchObject({ ok: true, data: 0 });
      expect(await invoke("get", only)).toMatchObject({ ok: false });
    } finally {
      records.delete(key);
    }
  }
}

test("stdio and independent HTTP sessions enforce current permissions when restoring, deleting and destroying models and relations", async () => {
  const stdio = new Client({ name: "startup-stdio", version: "1" });
  let stdioTools: string[];
  try {
    await stdio.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          "--no-env-file",
          "--preload",
          startupPreload("runtime"),
          "index.ts",
        ],
        cwd: resolve("apps/mcp"),
        env: {
          NODE_ENV: "production",
          API_SERVICE_URL: rbac.url.origin,
          RBAC_SECRET_KEY: secret,
        },
      }),
    );
    stdioTools = await discoverFixture(stdio);
    const caller = jwt.sign({ subject: { id: subjectId } }, secret, {
      expiresIn: 60,
    });
    const query = { method: "rbac.subject.authenticationMe", dryRun: false };
    expect(await callFixture(stdio, "sdk-call", query)).toMatchObject({
      ok: false,
    });
    expect(await callFixture(stdio, "sdk-call", query, caller)).toMatchObject({
      ok: true,
      data: { id: subjectId, authenticated: true },
    });
    await exerciseDeletedRecords(stdio, caller);
  } finally {
    await stdio.close();
  }

  await stopMcp();
  child = startMcp("runtime");
  const first = new Client({ name: "startup-http-first", version: "1" });
  const second = new Client({ name: "startup-http-second", version: "1" });
  let firstClosed = false;
  try {
    await waitForMcp();
    const [{ tokens: firstTokens }, { tokens: secondTokens }] =
      await Promise.all([signIn(), signIn()]);
    function transport(token: string) {
      return new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      });
    }
    const firstTransport = transport(firstTokens.access_token);
    const secondTransport = transport(secondTokens.access_token);
    await Promise.all([
      first.connect(firstTransport),
      second.connect(secondTransport),
    ]);
    expect(firstTransport.sessionId).toBeDefined();
    expect(secondTransport.sessionId).toBeDefined();
    expect(firstTransport.sessionId).not.toBe(secondTransport.sessionId);
    expect(await discoverFixture(first)).toEqual(stdioTools);
    await exerciseDeletedRecords(first);
    const readsBefore = currentSubjectReads;
    expect(await callFixture(first, "fixture-current-subject")).toMatchObject({
      ok: true,
      data: { id: subjectId, authenticated: true },
    });
    expect(currentSubjectReads).toBe(readsBefore + 1);
    expect(apiSawOperatorKey).toBe(false);
    expect(await callFixture(first, "fixture-counter")).toMatchObject({
      data: 1,
    });
    expect(await callFixture(first, "fixture-counter")).toMatchObject({
      data: 2,
    });
    expect(await callFixture(second, "fixture-counter")).toMatchObject({
      data: 1,
    });
    await firstTransport.terminateSession();
    await first.close();
    firstClosed = true;
    expect(await callFixture(second, "fixture-counter")).toMatchObject({
      data: 2,
    });
  } finally {
    await Promise.all([
      ...(firstClosed ? [] : [first.close()]),
      second.close(),
    ]);
    await stopMcp();
    child = startMcp();
    await waitForMcp();
  }
});

test("concurrent public registration stays bounded and completed login releases capacity", async () => {
  const callback = "http://127.0.0.1/callback";
  const clientId = await registerClient(callback);
  const existing = await redis.zcard("mcp:oauth:clients:pending");
  const responses = await Promise.all(
    Array.from({ length: 1010 - existing }, () =>
      fetch(`${base}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ redirect_uris: [callback] }),
      }),
    ),
  );
  expect(responses.filter((response) => response.status === 201)).toHaveLength(
    1000 - existing,
  );
  expect(responses.filter((response) => response.status === 429)).toHaveLength(
    10,
  );
  expect(await redis.zcard("mcp:oauth:clients:pending")).toBe(1000);
  expect(await redis.ttl("mcp:oauth:clients:pending")).toBe(-1);
  await signIn({ clientId, callback: "http://127.0.0.1:42001/callback" });
  expect(await redis.zcard("mcp:oauth:clients:pending")).toBe(999);
  await registerClient(callback);
  expect(await redis.zcard("mcp:oauth:clients:pending")).toBe(1000);
});

test("API redirects receive no forwarded credentials or request body", async () => {
  process.env.API_SERVICE_URL = rbac.url.origin;
  process.env.RBAC_SECRET_KEY = "synthetic-operator-key";
  const { installMcpFetchAuthForwarding, runWithMcpRequestAuthContext } =
    await import("../../apps/mcp/lib/auth-context");
  installMcpFetchAuthForwarding();

  for (const status of [301, 302, 303, 307, 308]) {
    await expect(
      fetch(`${rbac.url.origin}/redirect/${status}`, { redirect: "follow" }),
    ).rejects.toThrow();
    await expect(
      runWithMcpRequestAuthContext(
        { authorization: "Bearer synthetic-jwt" },
        () =>
          fetch(
            new Request(`${rbac.url.origin}/redirect/${status}`, {
              method: "POST",
              body: "synthetic-password-or-refresh",
              redirect: "follow",
            }),
          ),
      ),
    ).rejects.toThrow();
  }

  expect(sinkHits).toBe(0);
});
