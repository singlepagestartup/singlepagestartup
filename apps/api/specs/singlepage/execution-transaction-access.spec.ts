/**
 * BDD Suite: Administrative access to execution transactions
 * Given an administrator and a regular account
 * When they request transaction assignments or try to change a record
 * Then only the administrator can read the assignments and neither can write.
 */
import { Hono } from "hono";
import { sign } from "hono/jwt";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import {
  ParseQueryMiddleware,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { RBAC_JWT_SECRET } from "@sps/shared-utils";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import { Service as AuthorizationService } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/is-authorized";
import { Controller } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/app/api/src/lib/controller";

jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "transaction-roles-test-secret",
}));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { authenticationIsAuthorized: jest.fn() },
}));

it("exposes only the administrative read of transaction roles", async () => {
  const collection = "/api/rbac/executions-to-billing-module-transactions";
  const records = [
    { id: "00000000-0000-4000-8000-000000000448", variant: "work" },
  ];
  const permission = new PermissionService({} as never);
  permission.resolveByRoute = jest.fn().mockResolvedValue({
    rootPermission: { id: "root", path: "*" },
    permissionsToBillingModuleCurrencies: [],
  });
  const subjectRoles = [
    { subjectId: "admin-subject", roleId: "administrator" },
    { subjectId: "member-subject", roleId: "member" },
  ];
  const authorization = new AuthorizationService(
    {
      findFirstByField: jest.fn().mockResolvedValue({ tokensValidAfter: null }),
    } as never,
    {
      permission,
      rolesToPermissions: {
        find: jest.fn().mockResolvedValue([{ roleId: "administrator" }]),
      },
      subjectsToRoles: {
        find: jest.fn(async ({ params }: FindServiceProps) =>
          subjectRoles.filter(
            ({ subjectId }) =>
              subjectId ===
              params?.filters?.and?.find(({ column }) => column === "subjectId")
                ?.value,
          ),
        ),
      },
    } as never,
  );
  jest
    .mocked(rbacModuleSubjectApi.authenticationIsAuthorized)
    .mockImplementation(
      async ({ params, options }) =>
        (await authorization.execute({
          permission: { ...params.permission, type: "HTTP" },
          authorization: {
            value:
              new Headers(options?.headers).get("Authorization") ?? undefined,
          },
        })) as { ok: true; public: boolean },
    );

  const controller = new Controller({
    find: jest.fn().mockResolvedValue(records),
  } as never);
  const app = new Hono();
  app.use(new IsAuthorizedMiddleware().init());
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, collection + path, handler);
  }

  const headersFor = async (id: string) => ({
    Authorization:
      "Bearer " +
      (await sign(
        { subject: { id }, typ: "access" },
        RBAC_JWT_SECRET as string,
        "HS256",
      )),
  });
  const admin = await headersFor("admin-subject");
  const member = await headersFor("member-subject");
  const path = collection + "/admin-records";

  const read = await app.request(path, { headers: admin });
  expect(read.status).toBe(200);
  expect(await read.json()).toEqual({ data: records });
  expect((await app.request(path, { headers: member })).status).toBe(403);

  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    expect((await app.request(path, { method, headers: admin })).status).toBe(
      404,
    );
  }
  for (const [method, suffix] of [
    ["GET", "/"],
    ["GET", "/count"],
    ["GET", "/" + records[0].id],
    ["POST", "/"],
    ["POST", "/bulk"],
    ["POST", "/find-or-create"],
    ["PATCH", "/bulk"],
    ["PATCH", "/" + records[0].id],
    ["DELETE", "/" + records[0].id],
  ]) {
    expect(
      (await app.request(collection + suffix, { method, headers: admin }))
        .status,
    ).toBe(404);
  }
});
