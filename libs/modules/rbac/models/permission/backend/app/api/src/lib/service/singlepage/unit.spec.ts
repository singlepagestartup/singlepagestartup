/**
 * BDD Suite: Permission route resolution.
 * Given stored HTTP permissions
 * When a request resolves its method and path
 * Then the selected grant follows path precedence and observes revocation.
 */
import { type FindServiceProps } from "@sps/shared-backend-api";
import { Service } from ".";

interface IGrant {
  id: string;
  path: string;
  method: string;
  type: string;
  deletedAt?: Date;
}

const recordId = "00000000-0000-4000-8000-000000000448";
const otherId = "00000000-0000-4000-8000-000000000449";

function grant(id: string, path: string, method = "GET"): IGrant {
  return { id, path, method, type: "HTTP" };
}

function setup(permissions: IGrant[]) {
  const service = new Service({} as never);
  service.find = jest.fn(async ({ params }: FindServiceProps = {}) => {
    const filters = params?.filters?.and ?? [];
    const rows = permissions.filter(
      (permission) =>
        Boolean(permission.deletedAt) === (params?.deleted === "only") &&
        filters.every(({ column, method, value }) => {
          const field = Reflect.get(permission, column);
          if (method === "like") {
            return typeof field === "string" && field.includes(String(value));
          }
          return field === value;
        }),
    );
    if (
      params?.orderBy?.and?.some(
        ({ column, method }) => column === "id" && method === "asc",
      )
    ) {
      rows.sort((a, b) => a.id.localeCompare(b.id));
    }
    return rows as Awaited<ReturnType<Service["find"]>>;
  });
  const resolve = (route: string, method = "GET", exactOnly = false) =>
    service.resolveByRoute({
      permission: { type: "HTTP", method, route },
      exactOnly,
    });
  return { service, resolve };
}

describe.each([
  "/api/knowledge/chunks",
  "/api/billing/transactions/receipts",
  "/api/billing/wallets/populate",
  "/api/rbac/subjects-to-identities",
])("route resolution for %s", (base) => {
  it("resolves exact, template, UUID, and wildcard grants consistently and observes their removal", async () => {
    const route = `${base}/${recordId}`;
    const root = grant("root", "*", "*");
    const wildcard = grant("method", "*");
    const uuid = grant("uuid", `${base}/:uuid`);
    const template = grant("template", `${base}/[entity.id]`);
    const exact = grant("exact", route);
    const permissions = [root, wildcard, uuid, template, exact];
    const { resolve } = setup(permissions);

    await expect(
      resolve(`https://host.example${route}/?page=2`, "get"),
    ).resolves.toMatchObject({ permission: exact, rootPermission: root });
    permissions.pop();
    await expect(resolve(route)).resolves.toMatchObject({
      permission: template,
    });
    permissions.pop();
    await expect(resolve(route)).resolves.toMatchObject({ permission: uuid });
    permissions.pop();
    await expect(resolve(route)).resolves.toMatchObject({
      permission: wildcard,
    });
    permissions.pop();
    await expect(resolve(route)).resolves.toMatchObject({
      permission: undefined,
      rootPermission: root,
    });
    permissions.pop();
    await expect(resolve(route)).resolves.toMatchObject({
      permission: undefined,
      rootPermission: undefined,
    });
    permissions.push(exact);
    await expect(resolve(route)).resolves.toMatchObject({ permission: exact });
    await expect(resolve(route, "HEAD")).resolves.toMatchObject({
      permission: undefined,
    });
  });
});

it("does not consume count, bulk, action or mask literals as terminal record IDs", async () => {
  const base = "/api/rbac/roles";
  const template = grant("template", `${base}/[rbac.roles.id]`);
  const uuid = grant("uuid", `${base}/:uuid`);
  const { resolve } = setup([template, uuid]);
  for (const suffix of [
    "count",
    "bulk",
    "populate",
    ":uuid",
    "not-a-uuid",
    "[rbac.roles.id]",
  ]) {
    await expect(resolve(`${base}/${suffix}`)).resolves.toMatchObject({
      permission: undefined,
    });
  }
  await expect(resolve(`${base}/${recordId}`)).resolves.toMatchObject({
    permission: template,
  });
});

it("matches earlier ordinary path parameters such as a store selector while preserving a literal target UUID", async () => {
  const scope = grant(
    "scope",
    `/api/rbac/subjects/[rbac.subjects.id]/stores/[ecommerce.stores.id]/profiles/${recordId}/conversations`,
    "POST",
  );
  const { resolve } = setup([scope]);
  const route = `/api/rbac/subjects/${otherId}/stores/primary/profiles/${recordId}/conversations`;
  await expect(resolve(route, "POST")).resolves.toMatchObject({
    permission: scope,
  });
  await expect(
    resolve(
      route.replace(`/profiles/${recordId}`, `/profiles/${otherId}`),
      "POST",
    ),
  ).resolves.toMatchObject({ permission: undefined });
});

it.each(["GET", "HEAD"])(
  "keeps internal exact-only %s access independent of path masks",
  async (method) => {
    const route = `/api/rbac/subjects/me/file-storage-module/files/${recordId}/content`;
    const permissions = [
      grant(
        "template",
        route.replace(recordId, "[file-storage.files.id]"),
        method,
      ),
      grant("uuid", route.replace(recordId, ":uuid"), method),
      grant("method", "*", method),
    ];
    const { resolve } = setup(permissions);
    await expect(resolve(route, method, true)).resolves.toMatchObject({
      permission: undefined,
    });
    const exact = grant("exact", route, method);
    permissions.push(exact);
    await expect(resolve(route, method, true)).resolves.toMatchObject({
      permission: exact,
    });
    permissions.pop();
    await expect(resolve(route, method, true)).resolves.toMatchObject({
      permission: undefined,
    });
  },
);

it("selects the same fallback for list visibility and direct UUID reads", async () => {
  const collection = "/api/knowledge/chunks";
  const route = `${collection}/${recordId}`;
  const wildcard = grant("method", "*");
  const uuid = grant("uuid", `${collection}/:uuid`);
  const template = grant("template", `${collection}/[knowledge.chunks.id]`);
  const otherCollection = grant(
    "other",
    "/api/knowledge/sources/[knowledge.sources.id]",
  );
  const exact = grant("exact", route);
  const permissions = [wildcard, uuid, otherCollection, template, exact];
  const { service, resolve } = setup(permissions);
  const fallback = () => service.resolveCollectionReadFallback(collection);
  await expect(resolve(route)).resolves.toMatchObject({ permission: exact });
  await expect(fallback()).resolves.toBe(template);
  permissions.pop();
  await expect(resolve(route)).resolves.toMatchObject({ permission: template });
  await expect(fallback()).resolves.toBe(template);
  permissions.pop();
  await expect(resolve(route)).resolves.toMatchObject({ permission: uuid });
  await expect(fallback()).resolves.toBe(uuid);
  permissions.splice(1, 1);
  await expect(resolve(route)).resolves.toMatchObject({ permission: wildcard });
  await expect(fallback()).resolves.toBe(wildcard);
});

it("uses a stable template order for overlapping direct and collection fallback masks", async () => {
  const collection = "/api/knowledge/chunks";
  const first = grant("a", "/api/knowledge/[entity]/[id]");
  const second = grant("z", collection + "/[knowledge.chunks.id]");
  const { service, resolve } = setup([second, first]);
  await expect(resolve(`${collection}/${recordId}`)).resolves.toMatchObject({
    permission: first,
  });
  await expect(service.resolveCollectionReadFallback(collection)).resolves.toBe(
    first,
  );
  await expect(resolve(`${collection}/count`)).resolves.toMatchObject({
    permission: undefined,
  });
});

it("enforces UUID masks even in mixed templates", async () => {
  const template = grant("mixed", "/api/knowledge/:uuid/[name]");
  const { resolve } = setup([template]);
  await expect(
    resolve(`/api/knowledge/${recordId}/source`),
  ).resolves.toMatchObject({ permission: template });
  await expect(resolve("/api/knowledge/count/source")).resolves.toMatchObject({
    permission: undefined,
  });
});

it.each(["GET", "HEAD"])(
  "matches a %s terminal rest template for public asset names and observes its removal",
  async (method) => {
    const rest = grant("rest", "/public/[...name]", method);
    const exact = grant("exact", "/public/favicon.png", method);
    const permissions = [rest, exact];
    const { resolve } = setup(permissions);

    await expect(resolve("/public/favicon.png", method)).resolves.toMatchObject(
      {
        permission: exact,
      },
    );
    permissions.pop();
    for (const route of [
      "/public/favicon.png",
      "/public/file-storage/static/photo.png",
    ]) {
      await expect(resolve(route, method)).resolves.toMatchObject({
        permission: rest,
      });
      await expect(resolve(route, "POST")).resolves.toMatchObject({
        permission: undefined,
      });
    }
    for (const route of [
      "/public",
      "/public/",
      "/publicity/photo.png",
      "/public/[...name]",
    ]) {
      await expect(resolve(route, method)).resolves.toMatchObject({
        permission: undefined,
      });
    }
    permissions.pop();
    await expect(
      resolve("/public/file-storage/static/photo.png", method),
    ).resolves.toMatchObject({ permission: undefined });
  },
);

it("keeps terminal rest templates separate from UUID collection-read fallback", async () => {
  const collection = "/api/knowledge/chunks";
  const rest = grant("rest", `${collection}/[...name]`);
  const ordinary = grant("single", `${collection}/[id]`);
  const permissions = [rest, ordinary];
  const { service, resolve } = setup(permissions);

  await expect(service.resolveCollectionReadFallback(collection)).resolves.toBe(
    ordinary,
  );
  permissions.pop();
  await expect(resolve(`${collection}/nested/path`)).resolves.toMatchObject({
    permission: rest,
  });
  await expect(
    service.resolveCollectionReadFallback(collection),
  ).resolves.toBeUndefined();
});

it.each([
  "/public/[...1name]",
  "/public/[...name+]",
  "/public/[...name",
  "/public/[...name]/child",
  "/public/[...name]/[...name]",
])("ignores malformed rest template %s when resolving routes", async (path) => {
  const collection = "/api/knowledge/chunks";
  const malformed = grant("a", path);
  const record = grant("b", `${collection}/[id]`);
  const { resolve } = setup([malformed, record]);

  await expect(resolve(`${collection}/${recordId}`)).resolves.toMatchObject({
    permission: record,
  });
  await expect(resolve("/public/file.txt")).resolves.toMatchObject({
    permission: undefined,
  });
});

it("keeps a revoked concrete permission closed under an active public template", async () => {
  const base = "/api/blog/categories";
  const route = base + "/" + recordId;
  const { resolve } = setup([
    { ...grant("revoked", route), deletedAt: new Date() },
    grant("template", base + "/:uuid"),
    grant("wide", "*"),
  ]);
  expect((await resolve(route)).permission).toBeUndefined();
  expect((await resolve(base + "/" + otherId)).permission?.id).toBe("template");
});
it.each([
  ["GET", "/trash"],
  ["GET", "/trash/count"],
  ["GET", "/trash/:uuid"],
  ["POST", "/trash/:uuid/restore"],
  ["DELETE", "/trash/:uuid"],
  ["DELETE", "/cascade/:uuid"],
  ["DELETE", "/cascade/[blog.categories.id]"],
])(
  "resolves %s %s independently of the active collection",
  async (method, path) => {
    const base = "/api/blog/categories";
    const permissions = [
      grant("active", base, method),
      grant("activeById", base + "/:uuid", method),
      grant("method", "*", method),
      grant("rest", base + "/[...path]", method),
    ];
    const { resolve } = setup(permissions);
    const target = base + path.replace(/:uuid|\[[^/]+\]/, recordId);
    expect((await resolve(target, method)).permission).toBeUndefined();
    permissions.push(grant("specific", base + path, method));
    expect((await resolve(target, method)).permission?.id).toBe("specific");
  },
);

it.each([
  ["GET", "trash", "DELETE"],
  ["DELETE", "cascade", "GET"],
])(
  "limits %s %s to the granted record and method",
  async (method, resource, otherMethod) => {
    const base = "/api/blog/categories/";
    const path = base + resource + "/";
    const { resolve } = setup([grant("one", path + recordId, method)]);
    expect((await resolve(path + recordId, method)).permission?.id).toBe("one");
    expect((await resolve(path + otherId, method)).permission).toBeUndefined();
    expect(
      (await resolve(path + recordId, otherMethod)).permission,
    ).toBeUndefined();
    expect((await resolve(path, method)).permission).toBeUndefined();
    expect((await resolve(base + recordId, method)).permission).toBeUndefined();
    expect(
      (await resolve(base + "trash/" + recordId, "DELETE")).permission,
    ).toBeUndefined();
  },
);
