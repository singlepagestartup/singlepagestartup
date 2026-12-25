/**
 * BDD Suite: service-composed RBAC authorization.
 *
 * Given: Permission, roles-to-permissions, and subjects-to-roles services and the subject repository are injected.
 * When: authorization is evaluated.
 * Then: filtered service reads replace loopback API calls while public permissions remain public, and only unrevoked access tokens act as their subject.
 */

jest.mock("@sps/shared-utils", () => {
  const actual = jest.requireActual("@sps/shared-utils");

  return {
    ...actual,
    RBAC_JWT_SECRET: "test-jwt-secret",
  };
});

jest.mock("hono/jwt", () => ({
  verify: jest.fn().mockResolvedValue({
    subject: { id: "subject-1" },
  }),
}));

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { JwtTokenExpired } from "hono/utils/jwt/types";
import {
  ParseQueryMiddleware,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import { verify } from "hono/jwt";
import { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import { dataDirectory as roleDataDirectory } from "@sps/rbac/models/role/backend/repository/database";
import { dataDirectory as permissionDataDirectory } from "@sps/rbac/models/permission/backend/repository/database";
import { dataDirectory as rolesToPermissionsDataDirectory } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Service } from "./index";
import { Service as Logout } from "../logout";
import { Service as Me } from "../me";
import { Controller as SubjectTransactionsController } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/app/api/src/lib/controller";
import { Controller as TransactionCurrenciesController } from "@sps/billing/relations/transactions-to-currencies/backend/app/api/src/lib/controller";
import { Controller as TransactionWalletsController } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/controller";
import { Controller as BillingTransactionsController } from "@sps/billing/models/transaction/backend/app/api/src/lib/controller";
import { Controller as SubjectWalletsController } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/app/api/src/lib/controller";
import { Controller as StoreWalletsController } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/app/api/src/lib/controller";
import { Controller as SettlementsController } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/controller";
import { Controller as DepositWalletController } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/app/api/src/lib/controller";
import { Controller as WalletBalancesController } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/controller";
import { Controller as OrderTransactionAllocationsController } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/app/api/src/lib/controller";
import { Controller as SubjectTaskParticipantsController } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/app/api/src/lib/controller";
import { Controller as SubjectChatOwnersController } from "@sps/rbac/relations/subjects-to-social-module-chats/backend/app/api/src/lib/controller";
import { Controller as ChatTasksController } from "@sps/social/relations/chats-to-crm-module-tasks/backend/app/api/src/lib/controller";

/** Stub the permission resolver's database read. */
function createPermissionService(props: {
  permission?: Record<string, unknown>;
  rootPermission?: Record<string, unknown>;
}) {
  const service = new PermissionService({} as any);

  service.find = jest.fn().mockResolvedValue([]);
  service.resolveByRoute = jest.fn().mockResolvedValue({
    permission: props.permission,
    rootPermission: props.rootPermission,
    permissionsToBillingModuleCurrencies: [],
  });

  return service;
}

/**
 * The subject repository the service reads revocation marks from.
 */
function createSubjectRepository(subject?: Record<string, unknown> | null) {
  return {
    findFirstByField: jest.fn().mockResolvedValue(subject ?? undefined),
  };
}

beforeEach(() => {
  jest.mocked(verify).mockResolvedValue({ subject: { id: "subject-1" } });
});

describe("Given: injected RBAC services", () => {
  it.each([
    ["GET", "/deleted"],
    ["POST", "/11111111-1111-4111-8111-111111111111/restore"],
    ["DELETE", "/11111111-1111-4111-8111-111111111111/destroy"],
  ])(
    "requires a live role for %s %s even with a roleless permission",
    async (method, suffix) => {
      const collection = "/api/test/restricted";
      registerRecordRoute(collection);
      const permission = createPermissionService({
        permission: { id: "private" },
      });
      const links = {
        find: jest.fn().mockResolvedValue([]),
        restrictedPermissionIds: jest.fn(),
      };
      const service = new Service(
        createSubjectRepository({ tokensValidAfter: null }) as any,
        {
          permission,
          rolesToPermissions: links,
          subjectsToRoles: {
            find: jest.fn().mockResolvedValue([{ roleId: "admin" }]),
          },
        },
      );
      const read = (value?: string) =>
        service.execute({
          permission: { type: "HTTP", route: collection + suffix, method },
          authorization: { value },
        });
      await expect(read()).rejects.toThrow("Permission error");
      await expect(read("jwt")).rejects.toThrow("Permission error");
      links.find.mockResolvedValue([{ roleId: "admin" }]);
      await expect(read("jwt")).resolves.toEqual({ ok: true, public: false });
    },
  );

  it("observes permission creation, role assignment, subject assignment and removal on the next request", async () => {
    const path = "/api/rbac/subjects/1bd9d29b-038c-47dd-9c4a-9b18f1737098";
    const permission = createPermissionService({});
    const bindings = {
      restrictedPermissionIds: jest.fn().mockResolvedValue(new Set()),
      find: jest.fn().mockResolvedValue([]),
    };
    const memberships = { find: jest.fn().mockResolvedValue([]) };
    const service = new Service(
      createSubjectRepository({ tokensValidAfter: null }) as any,
      {
        permission,
        rolesToPermissions: bindings as any,
        subjectsToRoles: memberships as any,
      },
    );
    const read = (token?: string) =>
      service.execute({
        permission: { route: path, method: "GET", type: "HTTP" },
        authorization: { value: token },
      });
    (verify as jest.Mock).mockResolvedValue({
      subject: { id: path.split("/").at(-1) },
    });

    // Even the current Subject's raw record requires an explicit grant.
    await expect(read()).rejects.toThrow("Permission error");
    await expect(read("jwt")).rejects.toThrow("Permission error");
    jest.mocked(permission.resolveByRoute).mockResolvedValue({
      permission: { id: "record", path } as any,
      permissionsToBillingModuleCurrencies: [],
    });
    await expect(read()).resolves.toEqual({ ok: true, public: true });
    bindings.find.mockResolvedValue([{ roleId: "reader" }]);
    await expect(read()).rejects.toThrow("Permission error");
    await expect(read("jwt")).rejects.toThrow("Permission error");
    memberships.find.mockResolvedValue([{ roleId: "reader" }]);
    await expect(read("jwt")).resolves.toEqual({ ok: true, public: false });
    memberships.find.mockResolvedValue([]);
    await expect(read("jwt")).rejects.toThrow("Permission error");
    bindings.find.mockResolvedValue([]);
    bindings.restrictedPermissionIds.mockResolvedValue(new Set(["record"]));
    await expect(read()).rejects.toThrow("Permission error");
    await expect(read("jwt")).rejects.toThrow("Permission error");
    bindings.restrictedPermissionIds.mockResolvedValue(new Set());
    await expect(read()).resolves.toEqual({ ok: true, public: true });
    jest
      .mocked(permission.resolveByRoute)
      .mockResolvedValue({ permissionsToBillingModuleCurrencies: [] });
    await expect(read()).rejects.toThrow("Permission error");
  });
  /**
   * BDD Scenario
   * Given: a route resolves to a permission with no role relations.
   * When: an anonymous request is authorized.
   * Then: the existing role-less public-permission behavior is preserved.
   */
  it("When: the permission has no roles Then: keeps it public", async () => {
    const permission = {
      id: "permission-public",
      type: "HTTP",
      method: "GET",
      path: "/public-route",
    };
    const permissionService = createPermissionService({ permission });
    const rolesToPermissionsService = {
      restrictedPermissionIds: jest.fn().mockResolvedValue(new Set()),
      find: jest.fn().mockResolvedValue([]),
    };
    const service = new Service(createSubjectRepository() as any, {
      permission: permissionService as any,
      rolesToPermissions: rolesToPermissionsService as any,
      subjectsToRoles: { find: jest.fn() } as any,
    });

    await expect(
      service.execute({
        permission: { route: "/public-route", method: "GET", type: "HTTP" },
        authorization: {},
      }),
    ).resolves.toEqual({ ok: true, public: true });
    expect(permissionService.find).not.toHaveBeenCalled();
    expect(rolesToPermissionsService.find).toHaveBeenCalledTimes(1);
    expect(rolesToPermissionsService.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "permissionId",
              method: "eq",
              value: "permission-public",
            },
          ],
        },
      },
    });
  });

  /**
   * BDD Scenario
   * Given: a permission and subject share one role.
   * When: the subject JWT is authorized.
   * Then: only filtered relation-service queries are used and access succeeds.
   */
  it("When: the subject owns the permission role Then: authorizes through services", async () => {
    const rolesToPermissionsService = {
      restrictedPermissionIds: jest.fn().mockResolvedValue(new Set()),
      find: jest
        .fn()
        .mockResolvedValue([
          { permissionId: "permission-private", roleId: "role-owner" },
        ]),
    };
    const subjectsToRolesService = {
      find: jest
        .fn()
        .mockResolvedValue([{ subjectId: "subject-1", roleId: "role-owner" }]),
    };
    const service = new Service(
      createSubjectRepository({
        id: "subject-1",
        tokensValidAfter: null,
      }) as any,
      {
        permission: createPermissionService({
          permission: { id: "permission-private" },
        }) as any,
        rolesToPermissions: rolesToPermissionsService as any,
        subjectsToRoles: subjectsToRolesService as any,
      },
    );

    await expect(
      service.execute({
        permission: {
          route: "/private-route-for-service-test",
          method: "GET",
          type: "HTTP",
        },
        authorization: { value: "subject-jwt-for-service-test" },
      }),
    ).resolves.toEqual({ ok: true, public: false });
    expect(subjectsToRolesService.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: "subject-1" }],
        },
      },
    });
  });

  /**
   * BDD Scenario
   * Given: Hono rejects verification with its expired-token error, whose
   * message embeds the token.
   * When: a request carrying that token is authorized.
   * Then: the failure reaches the caller as a fixed authentication error that
   * repeats no part of the token.
   */
  it("When: the token is expired Then: fails with a token-free authentication error", async () => {
    const token =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWJqZWN0Ijp7ImlkIjoiMSJ9fQ.s1gn4tur3";

    (verify as jest.Mock).mockRejectedValueOnce(new JwtTokenExpired(token));

    const service = new Service(createSubjectRepository() as any, {
      permission: { resolveByRoute: jest.fn() } as any,
      rolesToPermissions: { find: jest.fn() } as any,
      subjectsToRoles: { find: jest.fn() } as any,
    });

    const execution = service.execute({
      permission: {
        route: "/private-route-for-expired-token",
        method: "GET",
        type: "HTTP",
      },
      authorization: { value: token },
    });

    await expect(execution).rejects.toThrow(
      "Authentication error. Token expired",
    );
    await expect(execution).rejects.not.toThrow(token);
  });
});

/**
 * BDD Suite: token type and revocation in authorization.
 *
 * Given: a route whose permission grants a role the subject holds.
 * When: the request carries a refresh token, a token signed before types
 * existed, or a token signed before its subject logged out.
 * Then: only an unrevoked access token acts as its subject; a token without a
 * type still does until it expires.
 */
describe("Given: a request that carries a subject token", () => {
  function createService(props: {
    subjectId: string;
    subjectRepository: ReturnType<typeof createSubjectRepository>;
  }) {
    return new Service(props.subjectRepository as any, {
      permission: createPermissionService({
        permission: { id: `permission-for-${props.subjectId}` },
      }) as any,
      rolesToPermissions: {
        find: jest.fn().mockResolvedValue([
          {
            permissionId: `permission-for-${props.subjectId}`,
            roleId: "role-member",
          },
        ]),
      } as any,
      subjectsToRoles: {
        find: jest
          .fn()
          .mockResolvedValue([
            { subjectId: props.subjectId, roleId: "role-member" },
          ]),
      } as any,
    });
  }

  function authorize(service: Service, token: string) {
    return service.execute({
      permission: {
        route: `/private-route-for-${token}`,
        method: "GET",
        type: "HTTP",
      },
      authorization: { value: token },
    });
  }

  /**
   * BDD Scenario
   * Given: a valid refresh token for a subject that holds the role.
   * When: it is presented as the request credential.
   * Then: it is refused, because only the refresh route accepts it.
   */
  it("When: a refresh token is presented Then: refuses it", async () => {
    (verify as jest.Mock).mockResolvedValueOnce({
      typ: "refresh",
      iat: Math.floor(Date.now() / 1000),
      subject: { id: "subject-refresh" },
    });

    const subjectRepository = createSubjectRepository({
      id: "subject-refresh",
      tokensValidAfter: null,
    });
    const service = createService({
      subjectId: "subject-refresh",
      subjectRepository,
    });

    await expect(authorize(service, "jwt-refresh")).rejects.toThrow(
      "Authentication error. Invalid token type",
    );
    expect(subjectRepository.findFirstByField).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: an access token and a token signed before token types existed,
   * each for a subject that holds the role and never logged out.
   * When: each is presented.
   * Then: both authorize the request.
   */
  it("When: an access token or an untyped token is presented Then: authorizes it", async () => {
    (verify as jest.Mock).mockResolvedValueOnce({
      typ: "access",
      iat: Math.floor(Date.now() / 1000),
      subject: { id: "subject-access" },
    });

    await expect(
      authorize(
        createService({
          subjectId: "subject-access",
          subjectRepository: createSubjectRepository({
            id: "subject-access",
            tokensValidAfter: null,
          }),
        }),
        "jwt-access",
      ),
    ).resolves.toEqual({ ok: true, public: false });

    (verify as jest.Mock).mockResolvedValueOnce({
      iat: Math.floor(Date.now() / 1000),
      subject: { id: "subject-untyped" },
    });

    await expect(
      authorize(
        createService({
          subjectId: "subject-untyped",
          subjectRepository: createSubjectRepository({
            id: "subject-untyped",
            tokensValidAfter: null,
          }),
        }),
        "jwt-untyped",
      ),
    ).resolves.toEqual({ ok: true, public: false });
  });

  /**
   * BDD Scenario
   * Given: an access token signed a minute before its subject logged out.
   * When: it is presented.
   * Then: it is refused as revoked, although it has not expired.
   */
  it("When: the token was signed before the subject logged out Then: refuses it", async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 60;

    (verify as jest.Mock).mockResolvedValueOnce({
      typ: "access",
      iat: issuedAt,
      subject: { id: "subject-revoked" },
    });

    const service = createService({
      subjectId: "subject-revoked",
      subjectRepository: createSubjectRepository({
        id: "subject-revoked",
        tokensValidAfter: new Date((issuedAt + 30) * 1000),
      }),
    });

    await expect(authorize(service, "jwt-revoked")).rejects.toThrow(
      "Authentication error. Token revoked",
    );
  });

  /**
   * BDD Scenario
   * Given: an authorized token and a logout that writes the revocation mark.
   * When: the token is presented again.
   * Then: the new mark is read and the token is refused immediately.
   */
  it("When: logout writes the revocation mark Then: the next request refuses the token", async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 60;

    (verify as jest.Mock).mockResolvedValue({
      typ: "access",
      iat: issuedAt,
      subject: { id: "subject-logout" },
    });

    const subjectRepository = createSubjectRepository({
      id: "subject-logout",
      tokensValidAfter: null,
    });
    const service = createService({
      subjectId: "subject-logout",
      subjectRepository,
    });

    await expect(authorize(service, "jwt-logout")).resolves.toEqual({
      ok: true,
      public: false,
    });

    subjectRepository.findFirstByField.mockResolvedValue({
      id: "subject-logout",
      tokensValidAfter: new Date(),
    });

    await expect(authorize(service, "jwt-logout")).rejects.toThrow(
      "Authentication error. Token revoked",
    );
  });

  /**
   * BDD Scenario (#240)
   * Given: a subject can read a private resource with an access token.
   * When: a new authorization reads the subject before logout but the
   * repository returns that snapshot after logout has finished.
   * Then: the next access attempt with the same token is refused as revoked.
   */
  it("refuses the next request when a pre-logout subject read finishes after logout", async () => {
    const token = "jwt-logout-delayed-read";
    const subject = {
      id: "subject-logout-delayed-read",
      tokensValidAfter: null as Date | null,
    };
    (verify as jest.Mock).mockResolvedValue({
      typ: "access",
      iat: Math.floor(Date.now() / 1000) - 60,
      subject: { id: subject.id },
    });

    const findSubject = (field: string, value: string) =>
      field === "id" && value === subject.id ? { ...subject } : undefined;
    const subjectRepository = createSubjectRepository();
    subjectRepository.findFirstByField.mockImplementation(
      async (field, value) => findSubject(field, value),
    );
    const service = createService({ subjectId: subject.id, subjectRepository });
    const me = new Me({
      findById: async ({ id }) =>
        (await subjectRepository.findFirstByField("id", id)) ?? null,
    });
    const logout = new Logout({
      me: (props) => me.execute(props),
      update: async ({ id, data }) => {
        if (id !== subject.id) {
          throw new Error("Unexpected subject update");
        }
        Object.assign(subject, data);
        return { ...subject };
      },
    });

    let notifyReadStarted!: () => void;
    const readStarted = new Promise<void>((resolve) => {
      notifyReadStarted = resolve;
    });
    let releaseRead!: () => void;
    const delayedRead = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });

    await expect(authorize(service, token)).resolves.toEqual({
      ok: true,
      public: false,
    });
    subjectRepository.findFirstByField.mockImplementationOnce(
      async (field, value) => {
        const snapshot = findSubject(field, value);
        notifyReadStarted();
        await delayedRead;
        return snapshot;
      },
    );
    const pendingAccess = Promise.allSettled([authorize(service, token)]);
    try {
      await Promise.race([
        readStarted,
        pendingAccess.then(() => {
          throw new Error("Access finished before starting the delayed read");
        }),
      ]);
      await logout.execute({ token });
    } finally {
      releaseRead();
      await pendingAccess;
    }

    await expect(authorize(service, token)).rejects.toThrow(
      "Authentication error. Token revoked",
    );
  });
});

describe("framework RBAC snapshots", () => {
  function readSeed<T>(directory: string): T[] {
    return readdirSync(directory)
      .filter((file) => file.endsWith(".json"))
      .map((file) => JSON.parse(readFileSync(join(directory, file), "utf-8")));
  }

  const permissions = readSeed<{ id: string; method: string; path: string }>(
    permissionDataDirectory,
  );
  const links = readSeed<{ permissionId: string; roleId: string }>(
    rolesToPermissionsDataDirectory,
  );
  const roles = readSeed<{ id: string; slug: string }>(roleDataDirectory);
  const admin = roles.find((role) => role.slug === "admin");

  it("does not grant GET by ID through a record mask", () => {
    const masks = permissions.filter(
      (row) =>
        row.method === "GET" &&
        /^\/api\/[^/]+\/[^/]+\/(?:\[[^/]+\]|:uuid|\*)$/.test(row.path),
    );
    expect(masks.map((row) => row.path)).toEqual([]);
  });

  it.each([
    "/api/ecommerce/orders",
    "/api/ecommerce/orders-to-products",
    "/api/ecommerce/orders-to-products/count",
    "/api/ecommerce/orders-to-products/[ecommerce.orders-to-products.id]/total",
    "/api/social/messages/count",
    "/api/notification/templates/count",
  ])("ships %s with the Admin role", (path) => {
    const permission = permissions.find(
      (row) => row.method === "GET" && row.path === path,
    );
    expect(admin).toBeDefined();
    expect(permission).toBeDefined();
    expect(links).toContainEqual(
      expect.objectContaining({
        permissionId: permission?.id,
        roleId: admin?.id,
      }),
    );
  });

  it("restricts counts at least as closely as their protected collection", () => {
    const collections = new Map(
      permissions
        .filter((row) => row.method === "GET")
        .map((row) => [row.path, row]),
    );
    const rolesFor = (id: string) =>
      links
        .filter((link) => link.permissionId === id)
        .map((link) => link.roleId);
    const exposed: string[] = [];
    for (const [path, count] of collections) {
      if (!path.endsWith("/count")) {
        continue;
      }
      const collection = collections.get(path.slice(0, -"/count".length));
      if (!collection) {
        continue;
      }
      const allowed = new Set(rolesFor(collection.id));
      const actual = rolesFor(count.id);
      if (
        allowed.size &&
        (!actual.length || actual.some((roleId) => !allowed.has(roleId)))
      ) {
        exposed.push(path);
      }
    }
    expect(exposed).toEqual([]);
  });
});

const relationAdministrativeControllers = [
  [
    "/api/billing/wallets-to-currencies",
    WalletBalancesController,
    ["walletId", "currencyId"],
  ],
  [
    "/api/ecommerce/orders-to-billing-module-transactions",
    OrderTransactionAllocationsController,
    ["orderId", "transactionId"],
  ],
  [
    "/api/rbac/subjects-to-crm-module-tasks",
    SubjectTaskParticipantsController,
    ["subjectId", "crmModuleTaskId"],
  ],
  [
    "/api/rbac/subjects-to-social-module-chats",
    SubjectChatOwnersController,
    ["subjectId", "socialModuleChatId"],
  ],
  [
    "/api/social/chats-to-crm-module-tasks",
    ChatTasksController,
    ["chatId", "crmModuleTaskId"],
  ],
] as const;

describe.each(relationAdministrativeControllers)(
  "relation list at %s",
  (_collection, Controller, endpointColumns) => {
    it("registers standard CRUD and forwards endpoint filters and pagination", async () => {
      const id = "00000000-0000-4000-8000-000000000448";
      const rows = [{ id }];
      const find = jest.fn().mockResolvedValue(rows);
      const controller = new Controller({ find } as never);

      expect(
        controller.httpRoutes.map(({ method, path }) => [method, path]),
      ).toEqual(
        expect.arrayContaining([
          ["GET", "/"],
          ["GET", "/count"],
          ["GET", "/:uuid"],
          ["PATCH", "/:uuid"],
          ["DELETE", "/:uuid"],
          ["POST", "/:uuid/restore"],
          ["DELETE", "/:uuid/destroy"],
        ]),
      );

      const app = new Hono();
      app.use(new ParseQueryMiddleware().init());
      for (const { method, path, handler } of controller.httpRoutes) {
        app.on(method, path, handler);
      }

      for (const column of endpointColumns) {
        const filters = [{ column, method: "eq", value: id }];
        const orderBy = [{ column: "id", method: "asc" }];
        const query = new URLSearchParams({
          "filters[and]": JSON.stringify(filters),
          "orderBy[and]": JSON.stringify(orderBy),
          limit: "10",
          offset: "20",
        });
        const response = await app.request("/?" + query);

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ data: rows });
        expect(find).toHaveBeenLastCalledWith({
          params: {
            filters: { and: filters },
            orderBy: { and: orderBy },
            limit: "10",
            offset: "20",
            populate: undefined,
          },
        });
      }
    });
  },
);

const administrativeControllers = [
  ["/api/billing/transactions", BillingTransactionsController],
  ["/api/billing/transactions-to-wallets", TransactionWalletsController],
  ["/api/billing/transactions-to-currencies", TransactionCurrenciesController],
  ["/api/rbac/subjects-to-billing-module-wallets", SubjectWalletsController],
  ["/api/ecommerce/stores-to-billing-module-wallets", StoreWalletsController],
  [
    "/api/rbac/subjects-to-billing-module-transactions",
    SubjectTransactionsController,
  ],
  ["/api/billing/transactions-to-transactions", SettlementsController],
  [
    "/api/ecommerce/orders-to-billing-module-payment-intents-to-billing-module-wallets",
    DepositWalletController,
  ],
] as const;
describe.each(administrativeControllers)(
  "routes for %s",
  (_collection, Controller) => {
    it("registers ordinary read and write operations", () => {
      const controller = new Controller({
        records: () => ({}),
      } as never);
      expect(
        controller.httpRoutes.map(({ method, path }) => [method, path]),
      ).toEqual(
        expect.arrayContaining([
          ["GET", "/"],
          ["GET", "/count"],
          ["GET", "/:uuid"],
          ["PATCH", "/:uuid"],
          ["DELETE", "/:uuid"],
          ["POST", "/:uuid/restore"],
          ["DELETE", "/:uuid/destroy"],
        ]),
      );
    });
  },
);
describe.each([
  ["GET", "/api/knowledge/chunks/00000000-0000-4000-8000-000000000075"],
  ["POST", "/api/file-storage/files/private"],
  ["POST", "/api/agent/agents/cron"],
  [
    "GET",
    "/api/billing/transactions/receipts/00000000-0000-4000-8000-000000000075",
  ],
  [
    "GET",
    "/api/rbac/subjects-to-identities/00000000-0000-4000-8000-000000000075",
  ],
  [
    "DELETE",
    "/api/rbac/subjects-to-identities/00000000-0000-4000-8000-000000000075",
  ],
  ["GET", "/api/billing/wallets/populate/00000000-0000-4000-8000-000000000075"],
])("authorization of %s %s", (method, route) => {
  it("applies the same role-less, role-assigned, and root decision to every path", async () => {
    const actor = "record-access-actor";
    const issuedAt = Math.floor(Date.now() / 1000);
    (verify as jest.Mock).mockResolvedValue({
      subject: { id: actor },
      iat: issuedAt,
    });
    const repository = createSubjectRepository({ tokensValidAfter: null });
    const roleLinks = {
      restrictedPermissionIds: jest.fn().mockResolvedValue(new Set()),
      find: jest.fn().mockResolvedValue([]),
    };
    const memberships = { find: jest.fn().mockResolvedValue([]) };
    const permission = createPermissionService({});
    const service = new Service(repository as any, {
      permission,
      rolesToPermissions: roleLinks as any,
      subjectsToRoles: memberships as any,
    });
    const check = (token?: string) =>
      service.execute({
        permission: { type: "HTTP", method, route },
        authorization: { value: token },
      });
    const resolve = (path?: string, root = false) => {
      const rule = path
        ? { id: "rule", type: "HTTP", method: root ? "*" : method, path }
        : undefined;
      jest.mocked(permission.resolveByRoute).mockResolvedValue({
        permission: root ? undefined : (rule as any),
        rootPermission: root ? (rule as any) : undefined,
        permissionsToBillingModuleCurrencies: [],
      });
    };
    resolve(route);
    await expect(check()).resolves.toEqual({ ok: true, public: true });
    roleLinks.find.mockResolvedValue([{ roleId: "writer" }]);
    await expect(check()).rejects.toThrow("Permission error");
    await expect(check("jwt")).rejects.toThrow("Permission error");
    memberships.find.mockResolvedValue([{ roleId: "writer" }]);
    await expect(check("jwt")).resolves.toEqual({ ok: true, public: false });
    resolve(undefined);
    await expect(check("jwt")).rejects.toThrow("Permission error");
    resolve("*", true);
    await expect(check("jwt")).resolves.toEqual({ ok: true, public: false });
    await expect(check()).rejects.toThrow("Permission error");
    roleLinks.find.mockResolvedValue([]);
    await expect(check("jwt")).rejects.toThrow("Permission error");
    repository.findFirstByField.mockResolvedValue(undefined);
    await expect(check("jwt")).rejects.toThrow("Subject not found");
  });
});
