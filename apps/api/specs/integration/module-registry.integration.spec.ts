/**
 * BDD Suite: API module registration.
 * Given the application and its effective Startup services and SDKs
 * When a caller reads a collection through the server SDK
 * Then the mounted endpoint serves that entity under the owning module.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

it("serves the registered models and relations through their public SDK routes", () => {
  const script = String.raw`
import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { defaultAppAssembly } from "@sps/shared-backend-api";
import { factory } from "@sps/shared-frontend-server-api";
import { factory as clientFactory, Provider, queryClient } from "@sps/shared-frontend-client-api";
import { API_SERVICE_URL, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { app, apiModules } from "./apps/api/app";

const routes = new Set(app.routes.map(({ method, path }) => method + " " + path));
const factoryOperations = {
  find: ["GET", ""],
  count: ["GET", "/count"],
  findById: ["GET", "/:uuid"],
  create: ["POST", ""],
  update: ["PATCH", "/:uuid"],
  delete: ["DELETE", "/:uuid"],
  restore: ["POST", "/trash/:uuid/restore"],
  destroy: ["DELETE", "/trash/:uuid"],
  findOrCreate: ["POST", "/find-or-create"],
  bulkCreate: ["POST", "/bulk"],
  bulkUpdate: ["PATCH", "/bulk"],
};
const clientMethods = Object.keys(clientFactory({host: API_SERVICE_URL, route: "/api/example/record", queryClient}));
const serverMethods = Object.keys(factory({host: API_SERVICE_URL, route: "/api/example/record"}));
const registered = new Map();
for (const [module, owner] of Object.entries(apiModules)) {
  for (const { type, route, app: resource } of owner.apps.apps) {
    const path = "/api/" + module + route;
    assert(!registered.has(path), "Duplicate resource " + path);
    registered.set(path, { type, service: resource.controller.service });
  }
}

let requestedPath;
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  assert.equal(url.origin, API_SERVICE_URL);
  assert.equal(request.method, "GET");
  requestedPath = url.pathname;
  const response = await app.request(request);
  assert.equal(response.status, 200, requestedPath);
  assert.match(response.headers.get("cache-control"), /no-store/, requestedPath);
  return response;
};

const entities = globSync("libs/modules/*/{models,relations}/*/sdk/model/index.ts");
for (const entry of entities) {
  const [, , module, kind, name] = entry.split("/");
  const root = "./libs/modules/" + module;
  const entity = root + "/" + kind + "/" + name;
  const { route, receiptRoute, populateRoute } = await import(entity + "/sdk/model");
  const resource = registered.get(route);
  assert(resource, "Missing resource " + route);
  registered.delete(route);
  assert.equal(resource.type + "s", kind, route);
  const { seed } = resource.service.repository.configuration.repository;
  assert.equal(seed.module, module, route);
  if (seed.active) {
    assert.equal(seed.name, name, route);
    assert.equal(seed.type, resource.type, route);
  }

  const { createServices } = await import(root + "/backend/app/api/src/lib/services");
  const services = defaultAppAssembly.getOrCreate(createServices);
  const key = name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
  assert(services[key] === resource.service, "Wrong service for " + route);

  const { content } = await import(root + "/backend/app/api/src/lib/content");
  const markdown = await import(entity + "/frontend/markdown");
  assert.deepEqual(content[kind][name], markdown.content, "Wrong Markdown policy for " + route);

  const { api: client, Provider: entityProvider, queryClient: entityQueryClient } = await import(entity + "/sdk/client");
  const { api: server } = await import(entity + "/sdk/server");
  assert.equal(client.route, route, entity);
  assert.equal(entityProvider, Provider, entity);
  assert.equal(entityQueryClient, queryClient, entity);
  for (const method of clientMethods) assert(method in client, entity + " client " + method);
  for (const method of serverMethods) {
    assert(method in server, entity + " server " + method);
    assert(Object.hasOwn(factoryOperations, method), "Missing operation mapping for " + method);
    const [verb, suffix] = factoryOperations[method];
    assert(routes.has(verb + " " + route + suffix), entity + " " + method);
  }
  requestedPath = undefined;
  const records = await server.find({
    metadataOnly: true,
    params: { limit: 1 },
    options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
  });
  assert.equal(requestedPath, route, entity);
  assert(Array.isArray(records) && records.length <= 1, "Invalid collection for " + route);
  if (receiptRoute) {
    assert(routes.has("GET " + receiptRoute + "/:uuid"), receiptRoute);
    assert.equal(typeof client.findByIdReceipt, "function", receiptRoute);
    assert.equal(typeof server.findByIdReceipt, "function", receiptRoute);
  }
  if (populateRoute) {
    assert(routes.has("GET " + populateRoute + "/:uuid"), populateRoute);
    assert.equal(typeof client.findByIdPopulate, "function", populateRoute);
    assert.equal(typeof server.findByIdPopulate, "function", populateRoute);
  }
}
assert.deepEqual([...registered.keys()], []);
for (const action of ["search", "generate", "index"]) {
  assert(routes.has("POST /api/knowledge/" + action), action);
}
process.exit(0);
`;
  const result = spawnSync(
    "bun",
    [
      "--env-file=apps/api/.env",
      "--tsconfig-override",
      "tsconfig.base.json",
      "--eval",
      script,
    ],
    {
      cwd: resolve(__dirname, "../../../.."),
      encoding: "utf8",
      timeout: 180000,
      env: {
        ...process.env,
        API_SERVICE_URL: "http://module-registry.test",
        RBAC_SECRET_KEY: "module-registry-test-key",
        RBAC_RATE_LIMIT_ENABLED: "false",
        MIDDLEWARE_HTTP_CACHE: "false",
        BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
        BUG_SERVICE_TELEGRAM_CHAT_ID: "",
      },
    },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || String(result.signal));
  }
}, 185000);
