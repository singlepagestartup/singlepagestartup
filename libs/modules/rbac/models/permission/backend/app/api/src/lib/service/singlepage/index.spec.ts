/**
 * BDD Suite: RBAC permission route resolution.
 *
 * Given: exact, bracket-template, and wildcard HTTP permissions can coexist.
 * When: a request route is resolved.
 * Then: exact paths win and only bracketed segments behave as dynamic masks.
 */

import {
  registerRecordRoute,
  registerAdministrativeRoute,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { Service } from ".";
import { providerIdentityAdminDeletePermissionPath } from "./sensitive-routes";

function createService() {
  const service = new Service({} as any);
  service.invalidateRouteResolutionCache();
  return service;
}

describe("Given: exact and masked RBAC permission paths", () => {
  /**
   * BDD Scenario
   * Given: an exact permission exists for the requested path.
   * When: the route is resolved.
   * Then: the exact permission is returned without scanning templates.
   */
  it("When: the exact path exists Then: resolves it before masks", async () => {
    const service = createService();
    const exactPermission = {
      id: "permission-exact",
      type: "HTTP",
      method: "GET",
      path: "/api/exact-profile-id/knowledge/sources",
    };
    service.find = jest.fn().mockImplementation(async (props: any) => {
      const pathFilter = props.params.filters.and.find(
        (filter: any) => filter.column === "path",
      );

      return pathFilter.method === "eq" &&
        pathFilter.value === exactPermission.path
        ? [exactPermission]
        : [];
    });

    await expect(
      service.resolveByRoute({
        permission: {
          type: "HTTP",
          method: "GET",
          route: exactPermission.path,
        },
      }),
    ).resolves.toEqual(
      expect.objectContaining({ permission: exactPermission }),
    );
    expect(service.find).not.toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: expect.arrayContaining([
              expect.objectContaining({ method: "like" }),
            ]),
          },
        }),
      }),
    );
  });

  /**
   * BDD Scenario
   * Given: requester profile, chat, and document ids are bracket masks but the target profile UUID is literal.
   * When: matching and non-matching target-profile routes are resolved.
   * Then: masked ids vary while the literal target profile cannot vary.
   */
  it("When: bracket masks are resolved Then: keeps the target profile UUID literal", async () => {
    const service = createService();
    const targetProfileId = "82d95822-2e14-4b5a-9576-2d1f11fa27c2";
    const templatePermission = {
      id: "permission-template",
      type: "HTTP",
      method: "PATCH",
      path: `/api/rbac/subjects/owner-id/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/profiles/${targetProfileId}/knowledge/sources/[knowledge.sources.id]`,
    };
    service.find = jest.fn().mockImplementation(async (props: any) => {
      const pathFilter = props.params.filters.and.find(
        (filter: any) => filter.column === "path",
      );

      return pathFilter.method === "like" ? [templatePermission] : [];
    });

    const matchingRoute = `/api/rbac/subjects/owner-id/social-module/profiles/requester-a/chats/chat-a/profiles/${targetProfileId}/knowledge/sources/document-a`;
    const foreignTargetRoute =
      "/api/rbac/subjects/owner-id/social-module/profiles/requester-b/chats/chat-b/profiles/another-profile-id/knowledge/sources/document-b";

    await expect(
      service.resolveByRoute({
        permission: {
          type: "HTTP",
          method: "PATCH",
          route: matchingRoute,
        },
      }),
    ).resolves.toEqual(
      expect.objectContaining({ permission: templatePermission }),
    );
    await expect(
      service.resolveByRoute({
        permission: {
          type: "HTTP",
          method: "PATCH",
          route: foreignTargetRoute,
        },
      }),
    ).resolves.toEqual(expect.objectContaining({ permission: undefined }));
  });
});

describe("UUID read permissions", () => {
  const collection = "/api/file-storage/files";
  beforeAll(() => registerRecordRoute(collection));
  const id = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
  const contentPermission = {
    path: `${collection}/:uuid/content`,
    method: "GET",
    type: "HTTP",
  };
  const readPermission = { ...contentPermission, path: `${collection}/:uuid` };

  function resolve(
    route: string,
    method = "GET",
    permissions = [readPermission, contentPermission],
    exactOnly = false,
  ) {
    const service = createService();
    service.find = jest
      .fn()
      .mockImplementation(async ({ params }: FindServiceProps) => {
        const path = params?.filters?.and.find(
          (filter) => filter.column === "path",
        );
        if (!path || path.method === "like") {
          return [];
        }
        return permissions.filter(
          (permission) =>
            permission.path === path.value && permission.method === method,
        );
      });
    return service.resolveByRoute({
      permission: { type: "HTTP", method, route },
      exactOnly,
    });
  }

  it.each(["GET", "HEAD"])(
    "never falls back to a masked or wildcard stream grant for %s",
    async (method) => {
      const path = `/api/rbac/subjects/me/file-storage-module/files/${id}/content`;
      const grants = [path.replace(id, ":uuid"), "*"].map((path) => ({
        path,
        method,
        type: "HTTP",
      }));
      expect(
        (await resolve(path, method, grants, true)).permission,
      ).toBeUndefined();
      const exact = { path, method, type: "HTTP" };
      expect(
        (await resolve(path, method, [...grants, exact], true)).permission,
      ).toBe(exact);
    },
  );

  it("refuses a masked file GET and checks an exact permission independently of content", async () => {
    const exact = { ...readPermission, path: `${collection}/${id}` };
    expect((await resolve(exact.path)).permission).toBeUndefined();
    expect((await resolve(exact.path + "/content")).permission).toBe(
      contentPermission,
    );
    expect(
      (await resolve(exact.path, "GET", [readPermission, exact])).permission,
    ).toBe(exact);
  });

  it.each([
    "dump",
    "count",
    "future-action",
    ":uuid",
    "%64ump",
    "dump/content",
    `${id}/delete`,
    `${id}/content/`,
  ])("does not grant %s through a record permission", async (suffix) => {
    expect(
      (await resolve(`${collection}/${suffix}`)).permission,
    ).toBeUndefined();
  });

  it("requires a separate HEAD permission for content", async () => {
    expect(
      (await resolve(`${collection}/${id}/content`, "HEAD")).permission,
    ).toBeUndefined();
  });
});

describe.each([
  "/api/billing/transactions",
  "/api/crm/tasks",
  "/api/billing/wallets-to-currencies",
  "/api/ecommerce/orders-to-billing-module-transactions",
  "/api/rbac/subjects-to-crm-module-tasks",
  "/api/rbac/subjects-to-identities",
  "/api/rbac/subjects-to-social-module-chats",
  "/api/social/chats-to-crm-module-tasks",
  "/api/ecommerce/orders-to-crm-module-tasks-to-stages",
  "/api/ecommerce/orders-to-products-to-billing-module-transactions",
])("administrative list permission for %s", (collection) => {
  it("uses the exact collection and item grants or the root grant", async () => {
    registerRecordRoute(collection);
    registerAdministrativeRoute(collection, "GET");
    const service = createService();
    const item = {
      id: "item",
      type: "HTTP",
      method: "GET",
      path: collection + "/[id]",
    };
    const record = {
      ...item,
      id: "record",
      path: collection + "/00000000-0000-4000-8000-000000000448",
    };
    const wildcardGet = { ...item, id: "wildcard-get", path: "*" };
    const root = { ...wildcardGet, id: "root", method: "*" };
    const admin = { ...item, id: "admin", path: collection };
    const permissions = [item, wildcardGet, root];
    service.find = jest.fn(async ({ params }: FindServiceProps = {}) => {
      const filters = params?.filters?.and ?? [];
      return permissions.filter((permission) =>
        filters.every(({ column, method, value }) => {
          const field = Reflect.get(permission, column);
          if (method === "like") {
            return typeof field === "string" && field.includes(String(value));
          }
          return field === value;
        }),
      ) as Awaited<ReturnType<Service["find"]>>;
    });
    const resolve = (route: string, method = "GET") =>
      service.resolveByRoute({ permission: { route, method, type: "HTTP" } });

    await expect(resolve(record.path)).resolves.toMatchObject({
      permission: undefined,
      rootPermission: root,
    });
    permissions.push(record);
    await expect(resolve(record.path)).resolves.toMatchObject({
      permission: record,
      rootPermission: root,
    });
    await expect(resolve(admin.path)).resolves.toEqual({
      permission: undefined,
      rootPermission: root,
      permissionsToBillingModuleCurrencies: [],
    });

    permissions.push(admin);
    await expect(resolve(admin.path)).resolves.toMatchObject({
      permission: admin,
      rootPermission: root,
    });
    await expect(resolve(admin.path, "HEAD")).resolves.toMatchObject({
      permission: undefined,
      rootPermission: root,
    });
  });
});

it("resolves a mounted wallet history projection only from the exact grant or root", async () => {
  const service = createService();
  const collection = "/api/billing/wallets/admin-records";
  registerAdministrativeRoute(collection + "/:uuid", "GET");
  const path = collection + "/00000000-0000-4000-8000-000000000448";
  const other = collection + "/00000000-0000-4000-8000-000000000449";
  const permission = { id: "history", method: "GET", type: "HTTP", path };
  const permissions = [
    permission,
    { ...permission, id: "wildcard", path: "*" },
  ];
  service.find = jest.fn(
    async ({ params }: FindServiceProps = {}) =>
      permissions.filter((item) =>
        (params?.filters?.and ?? []).every(
          ({ column, value }) => Reflect.get(item, column) === value,
        ),
      ) as Awaited<ReturnType<Service["find"]>>,
  );
  const resolve = (route: string) =>
    service.resolveByRoute({
      permission: { route, method: "GET", type: "HTTP" },
    });
  await expect(resolve(path)).resolves.toMatchObject({ permission });
  await expect(resolve(other)).resolves.toMatchObject({
    permission: undefined,
    rootPermission: undefined,
  });
});

it("resolves the transaction receipt only from its exact record grant or root", async () => {
  const service = createService();
  const path =
    "/api/billing/transactions/receipts/00000000-0000-4000-8000-000000000448";
  const otherReceipt =
    "/api/billing/transactions/receipts/00000000-0000-4000-8000-000000000449";
  const permission = { id: "receipt", method: "GET", type: "HTTP", path };
  const permissions = [
    permission,
    {
      ...permission,
      id: "mask",
      path: "/api/billing/transactions/receipts/[id]",
    },
    { ...permission, id: "wildcard-get", path: "*" },
  ];
  service.find = jest.fn(
    async ({ params }: FindServiceProps = {}) =>
      permissions.filter((item) =>
        (params?.filters?.and ?? []).every(
          ({ column, value }) => Reflect.get(item, column) === value,
        ),
      ) as Awaited<ReturnType<Service["find"]>>,
  );
  const resolve = (route: string) =>
    service.resolveByRoute({
      permission: { route, method: "GET", type: "HTTP" },
    });
  await expect(resolve(path)).resolves.toMatchObject({ permission });
  await expect(resolve(otherReceipt)).resolves.toMatchObject({
    permission: undefined,
    rootPermission: undefined,
  });
  expect(await service.isSensitiveRoute(path, "GET")).toBe(true);
});

it("keeps provider relation deletion behind an explicit DELETE grant or root", async () => {
  const service = createService();
  const collection = "/api/rbac/subjects-to-identities";
  const route =
    collection + "/admin-records/00000000-0000-4000-8000-000000000448";
  const root = { id: "root", method: "*", path: "*", type: "HTTP" };
  const regularDelete = {
    ...root,
    id: "login-delete",
    method: "DELETE",
    path: collection + "/[rbac.subjects-to-identities.id]",
  };
  const wildcardDelete = { ...regularDelete, id: "wildcard", path: "*" };
  const broadMask = {
    ...regularDelete,
    id: "mask",
    path: collection + "/[action]/[id]",
  };
  const adminDelete = {
    ...regularDelete,
    id: "provider-delete",
    path: providerIdentityAdminDeletePermissionPath,
  };
  const adminRead = {
    ...root,
    id: "admin-read",
    method: "GET",
    path: collection + "/admin-records",
  };
  const permissions = [
    root,
    regularDelete,
    wildcardDelete,
    broadMask,
    adminRead,
  ];
  service.find = jest.fn(async ({ params }: FindServiceProps = {}) => {
    const filters = params?.filters?.and ?? [];
    return permissions.filter((item) =>
      filters.every(({ column, method, value }) =>
        method === "like"
          ? Reflect.get(item, column).includes(String(value))
          : Reflect.get(item, column) === value,
      ),
    ) as Awaited<ReturnType<Service["find"]>>;
  });
  const resolve = (path: string) =>
    service.resolveByRoute({
      permission: { route: path, method: "DELETE", type: "HTTP" },
    });

  await expect(resolve(route)).resolves.toMatchObject({
    permission: undefined,
    rootPermission: root,
  });
  await expect(
    resolve(collection + "/" + route.split("/").at(-1)),
  ).resolves.toMatchObject({
    permission: regularDelete,
  });
  await expect(service.isSensitiveRoute(route, "DELETE")).resolves.toBe(true);

  permissions.push(adminDelete);
  await expect(resolve(route)).resolves.toMatchObject({
    permission: adminDelete,
    rootPermission: root,
  });

  const specificRowDelete = { ...adminDelete, id: "one-row", path: route };
  permissions.push(specificRowDelete);
  await expect(resolve(route)).resolves.toMatchObject({
    permission: specificRowDelete,
  });
});

it("requires the actual GET grant even with a public template and wildcard", async () => {
  registerRecordRoute("/api/website-builder/slides");
  const service = createService();
  const route =
    "/api/website-builder/slides/3f2504e0-4f89-11d3-9a0c-0305e82c3301";
  const paths = [
    "/api/website-builder/slides/:uuid",
    "/api/website-builder/slides/[website-builder.slides.id]",
    "*",
  ];
  service.find = jest
    .fn()
    .mockImplementation(async ({ params }: FindServiceProps) => {
      const value = (field: string) =>
        params?.filters?.and?.find((row) => row.column === field)?.value;
      return value("method") === "GET"
        ? paths
            .filter((path) => path === value("path"))
            .map((path) => ({ path, method: "GET", type: "HTTP" }))
        : [];
    });
  const read = () =>
    service.resolveByRoute({
      permission: { type: "HTTP", method: "GET", route },
    });
  expect((await read()).permission).toBeUndefined();
  paths.push(route);
  expect((await read()).permission?.path).toBe(route);
  paths.pop();
  expect((await read()).permission).toBeUndefined();
});
