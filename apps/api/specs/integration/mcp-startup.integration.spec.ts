/**
 * BDD Suite: inherited MCP operations and a scoped Startup Article service.
 * Given the generic MCP tools and a project Article service in an API assembly
 * When an MCP client reads or creates an Article through the public SDK
 * Then the mounted controller calls the project service under the caller's access,
 * and a local preview makes no API request.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

it("uses the mounted Startup Article service for authorized reads and commits but previews locally", () => {
  const origin = "http://mcp-startup.test";
  const script = String.raw`
import assert from "node:assert/strict";
import { Hono } from "hono";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createAppAssembly, registerRecordRoute, type IRepository } from "@sps/shared-backend-api";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { route as articleRoute, type IModel } from "@sps/blog/models/article/sdk/model";
import { serviceBootstrap } from "@sps/blog/models/article/backend/app/api/src/lib/bootstrap";
import { Configuration } from "@sps/blog/models/article/backend/app/api/src/lib/configuration";
import { Service as StartupArticleService } from "@sps/blog/models/article/backend/app/api/src/lib/service";
import { createMcpServer } from "./apps/mcp/actions";
import { composeMcpCatalog } from "./apps/mcp/content-management/registrations";
import { singlepage } from "./apps/mcp/content-management/singlepage";
import { runWithMcpRequestAuthContext } from "./apps/mcp/lib/auth-context";

const origin = process.env.API_SERVICE_URL;
const id = "10000000-0000-4000-8000-000000000001";
const createdId = "10000000-0000-4000-8000-000000000002";
const path = articleRoute + "/" + id;
const createdPath = articleRoute + "/" + createdId;
const allowed = "mcp-fixture-reader";
const denied = "mcp-fixture-visitor";
const configuration = new Configuration().getConfiguration();
const unexpectedRepositoryCall = async () => {
  throw new Error("This computed Article fixture does not use a database repository");
};
const repository: IRepository = {
  configuration,
  find: unexpectedRepositoryCall,
  count: unexpectedRepositoryCall,
  findByField: unexpectedRepositoryCall,
  findFirstByField: unexpectedRepositoryCall,
  insert: unexpectedRepositoryCall,
  deleteFirstByField: unexpectedRepositoryCall,
  updateFirstByField: unexpectedRepositoryCall,
  consumeFirstByField: unexpectedRepositoryCall,
  dump: unexpectedRepositoryCall,
  seed: unexpectedRepositoryCall,
};
const date = new Date("2026-01-01T00:00:00.000Z");
const article: IModel = {
  id,
  createdAt: date,
  updatedAt: date,
  variant: "default",
  adminTitle: "Fixture article",
  slug: "fixture-article",
  className: null,
  metadata: {},
  title: { en: "Original" },
  subtitle: {},
  description: {},
};
const articles = new Map([[id, article]]);
const operations: string[] = [];

function projectArticle(record: IModel): IModel {
  return { ...record, title: { en: "Project: " + record.title?.en } };
}

// Override only this Article service for the mounted application. Its state is
// an in-process fixture, so this scenario neither needs nor changes the database.
class ProjectArticleService extends StartupArticleService {
  override async findById(props: { id: string }) {
    operations.push("read");
    const record = articles.get(props.id);
    return record ? projectArticle(record) : null;
  }

  override async create(props: { data: { title: { en: string }; slug: string; adminTitle: string } }) {
    operations.push("create");
    assert.equal(props.data.title.en, "Submitted");
    const created = {
      ...article,
      id: createdId,
      slug: props.data.slug,
      adminTitle: props.data.adminTitle,
      title: props.data.title,
    };
    articles.set(created.id, created);
    return projectArticle(created);
  }
}

const assembly = createAppAssembly(({ overrideServiceWith }) => {
  overrideServiceWith(serviceBootstrap, () => new ProjectArticleService(repository));
});
const { app: articleApp, service } = await serviceBootstrap.bootstrap(assembly);
assert(service instanceof ProjectArticleService);
assert.equal(articleApp.controller.service, service);
registerRecordRoute(articleRoute, configuration.repository);

const authorizationChecks: unknown[] = [];
const http = new Hono();
http.onError(articleApp.exceptionFilter.catch.bind(articleApp.exceptionFilter));
http.use(new IsAuthorizedMiddleware({
  dispatchAuthorizationRequest: async (url, init) => {
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, "/api/rbac/subjects/authentication/is-authorized");
    const token = new Headers(init.headers).get("authorization");
    const permission = {
      route: url.searchParams.get("permission[route]"),
      method: url.searchParams.get("permission[method]"),
      type: url.searchParams.get("permission[type]"),
    };
    authorizationChecks.push([token, permission.method, permission.route, permission.type]);
    const read = permission.method === "GET" &&
      (permission.route === path || permission.route === createdPath);
    const create = permission.method === "POST" && permission.route === articleRoute;
    if (token === allowed && permission.type === "HTTP" && (read || create)) {
      return Response.json({ data: { ok: true, public: false } });
    }
    return Response.json({ error: "Permission error. Fixture caller is denied" }, { status: 403 });
  },
}).init());
http.route(articleRoute, articleApp.hono);

const originalFetch = globalThis.fetch;
const requests: unknown[] = [];
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  assert.equal(url.origin, origin);
  assert([path, createdPath, articleRoute].includes(url.pathname));
  assert(!request.headers.has("x-rbac-secret-key"));
  const response = await http.request(request);
  requests.push([request.method, url.pathname, request.headers.get("authorization"), response.status]);
  return response;
};

const server = createMcpServer(composeMcpCatalog(singlepage));
const client = new Client({ name: "mcp-startup-api-fixture", version: "1.0.0" });
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
await server.connect(serverTransport);
await client.connect(clientTransport);
const selector = { module: "blog", model: "article", id };
async function call(name: string, args: Record<string, unknown>, token: string) {
  const result = await runWithMcpRequestAuthContext(
    { authorization: "Bearer " + token },
    () => client.callTool({ name, arguments: args }),
  );
  const content = CallToolResultSchema.parse(result).content[0];
  assert(content?.type === "text");
  return JSON.parse(content.text);
}

try {
  const read = await call("model-record-get", selector, allowed);
  assert.equal(read.ok, true);
  assert.deepEqual(read.data.title, { en: "Project: Original" });
  const unauthorizedRead = await call("model-record-get", selector, denied);
  assert.equal(unauthorizedRead.ok, false);
  assert.deepEqual(operations, ["read"]);

  const input = {
    module: "blog",
    model: "article",
    data: {
      slug: "created-fixture-article",
      adminTitle: "Created fixture article",
      title: { en: "Submitted" },
    },
  };
  const preview = await call("model-record-create", input, allowed);
  assert.equal(preview.ok, true);
  assert.equal(preview.data.operation, "create");
  assert.deepEqual(preview.data.data.title, input.data.title);
  assert.equal(requests.length, 2);
  assert.deepEqual(operations, ["read"]);

  const commitInput = { ...input, dryRun: false };
  const committed = await call("model-record-create", commitInput, allowed);
  assert.equal(committed.ok, true);
  assert.equal(committed.data.id, createdId);
  assert.deepEqual(committed.data.title, { en: "Project: Submitted" });
  const unauthorizedCommit = await call("model-record-create", commitInput, denied);
  assert.equal(unauthorizedCommit.ok, false);
  const readBack = await call("model-record-get", { ...selector, id: committed.data.id }, allowed);
  assert.deepEqual(readBack.data.title, committed.data.title);
  assert.deepEqual(operations, ["read", "create", "read"]);
  assert.deepEqual(requests, [
    ["GET", path, "Bearer " + allowed, 200],
    ["GET", path, "Bearer " + denied, 403],
    ["POST", articleRoute, "Bearer " + allowed, 201],
    ["POST", articleRoute, "Bearer " + denied, 403],
    ["GET", createdPath, "Bearer " + allowed, 200],
  ]);
  assert.deepEqual(authorizationChecks, [
    [allowed, "GET", path, "HTTP"],
    [denied, "GET", path, "HTTP"],
    [allowed, "POST", articleRoute, "HTTP"],
    [denied, "POST", articleRoute, "HTTP"],
    [allowed, "GET", createdPath, "HTTP"],
  ]);
} finally {
  await client.close();
  await server.close();
  globalThis.fetch = originalFetch;
}
process.exit(0);
`;
  const result = spawnSync(
    "bun",
    [
      "--no-env-file",
      "--tsconfig-override",
      "tsconfig.base.json",
      "--eval",
      script,
    ],
    {
      cwd: resolve(__dirname, "../../../.."),
      encoding: "utf8",
      timeout: 60000,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test",
        API_SERVICE_URL: origin,
        NEXT_PUBLIC_API_SERVICE_URL: origin,
      },
    },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || String(result.signal));
  }
}, 65000);
