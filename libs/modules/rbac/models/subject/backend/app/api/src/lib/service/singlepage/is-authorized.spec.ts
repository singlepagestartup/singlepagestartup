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
  consistencyContext,
  registerRecordRoute,
  resourceIdentity,
  ParseQueryMiddleware,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { verify } from "hono/jwt";
import { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import { dataDirectory as roleDataDirectory } from "@sps/rbac/models/role/backend/repository/database";
import {
  dataDirectory as permissionDataDirectory,
  Table as Permission,
} from "@sps/rbac/models/permission/backend/repository/database";
import {
  dataDirectory as rolesToPermissionsDataDirectory,
  Table as RoleGrant,
} from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Service } from "./is-authorized";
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

/**
 * A real permission service, so the sensitive-route policy under test is the
 * framework one. Only the route resolution is stubbed, because that is the
 * database read.
 */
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

describe("Given: injected RBAC services", () => {
  it("uses runtime invalidation only on the matching guest GET and validates nested reads against PostgreSQL", async () => {
    const collection = "/api/test/public-cache";
    registerRecordRoute(collection);
    const path = collection + "/1bd9d29b-038c-47dd-9c4a-9b18f1737098";
    const permission = createPermissionService({
      permission: { id: "p", path },
    });
    const links = { find: jest.fn().mockResolvedValue([]) };
    const service = new Service(createSubjectRepository() as any, {
      permission,
      rolesToPermissions: links as any,
      subjectsToRoles: { find: jest.fn() } as any,
    });
    const props = {
      permission: { type: "HTTP" as const, method: "GET", route: path },
      authorization: {},
    };
    const resources = [
      resourceIdentity(Permission),
      resourceIdentity(RoleGrant),
    ];
    const versions = { [resources[0]]: "1", [resources[1]]: "1" };
    const validate = jest
      .spyOn(ConsistencyStore.prototype, "versions")
      .mockImplementation(async () => versions);
    const read = (allowPublicCache?: string, current = true) =>
      consistencyContext.run(
        {
          allowPublicCache,
          isCurrent: () => current,
          complete: true,
          dependencies: new Map(Object.entries(versions)),
          resources: new Set(resources),
          isCovered: async () => true,
        },
        () => service.execute(props),
      );
    try {
      await expect(read(path, false)).resolves.toEqual({
        ok: true,
        public: true,
      });
      expect(links.find).toHaveBeenCalledTimes(1);
      links.find.mockClear();
      await expect(read()).resolves.toEqual({ ok: true, public: true });
      expect(links.find).toHaveBeenCalledTimes(1);
      await expect(read(path)).resolves.toEqual({ ok: true, public: true });
      expect(validate).not.toHaveBeenCalled();
      await expect(read(collection)).resolves.toEqual({
        ok: true,
        public: true,
      });
      expect(validate).toHaveBeenCalledTimes(1);
      await expect(read()).resolves.toEqual({ ok: true, public: true });
      expect(validate).toHaveBeenCalledTimes(2);
      expect(links.find).toHaveBeenCalledTimes(1);
      versions[resources[1]] = "2";
      links.find.mockResolvedValue([{ roleId: "member" }]);
      await expect(read(path, false)).rejects.toThrow("Permission error");
      expect(validate).toHaveBeenCalledTimes(3);
      await expect(service.execute(props)).rejects.toThrow("Permission error");
      expect(links.find).toHaveBeenCalledTimes(3);
    } finally {
      validate.mockRestore();
    }
  });
  it("publishes an exact role GET independently of the list and rechecks every role binding", async () => {
    const collection = "/api/rbac/roles";
    registerRecordRoute(collection);
    const path = collection + "/1bd9d29b-038c-47dd-9c4a-9b18f1737098";
    const permission = createPermissionService({
      permission: { id: "record", path },
    });
    const policy = jest.spyOn(permission, "isSensitiveRoute");
    const bindings = { find: jest.fn().mockResolvedValue([]) };
    const memberships = { find: jest.fn().mockResolvedValue([]) };
    const service = new Service(
      createSubjectRepository({ tokensValidAfter: null }) as any,
      {
        permission,
        rolesToPermissions: bindings as any,
        subjectsToRoles: memberships as any,
      },
    );
    const read = (route: string, token?: string) =>
      service.execute({
        permission: { route, method: "GET", type: "HTTP" },
        authorization: { value: token },
      });
    await expect(read(path)).resolves.toEqual({ ok: true, public: true });
    expect(policy).toHaveBeenCalledWith(path, "GET", path);
    bindings.find.mockResolvedValue([{ roleId: "reader" }]);
    await expect(read(path)).rejects.toThrow("Permission error");
    await expect(read(path, "role-test")).rejects.toThrow("Permission error");
    memberships.find.mockResolvedValue([{ roleId: "reader" }]);
    await expect(read(path, "role-test")).resolves.toEqual({
      ok: true,
      public: false,
    });
    memberships.find.mockResolvedValue([]);
    await expect(read(path, "role-test")).rejects.toThrow("Permission error");
    bindings.find.mockResolvedValue([]);
    for (const route of [collection, collection + "/count"]) {
      jest.mocked(permission.resolveByRoute).mockResolvedValue({
        permission: { id: "legacy", path: route } as any,
        permissionsToBillingModuleCurrencies: [],
      });
      await expect(read(route)).resolves.toEqual({ ok: true, public: true });
    }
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
 * BDD Suite: role-less permissions and the sensitive-route subtraction.
 *
 * Given: a route resolves to a permission row with no role relations.
 * When: authorization is evaluated for an anonymous and for a role-holding caller.
 * Then: ordinary public routes stay public and sensitive routes require a role.
 */
describe("Given: a role-less permission on a sensitive route", () => {
  /**
   * BDD Scenario
   * Given: the seeded identity collection permission carries no role.
   * When: an anonymous request is authorized.
   * Then: it is refused instead of falling public by omission.
   */
  it.each([
    "/api/rbac/identities",
    "/api/rbac/subjects-to-file-storage-module-files",
  ])(
    "denies an anonymous read with a role-less permission for %s",
    async (path) => {
      const service = new Service(createSubjectRepository() as any, {
        permission: createPermissionService({
          permission: {
            id: `roleless:${path}`,
            type: "HTTP",
            method: "GET",
            path,
          },
        }) as any,
        rolesToPermissions: { find: jest.fn().mockResolvedValue([]) } as any,
        subjectsToRoles: { find: jest.fn() } as any,
      });

      await expect(
        service.execute({
          permission: {
            route: path,
            method: "GET",
            type: "HTTP",
          },
          authorization: {},
        }),
      ).rejects.toThrow("Permission error");
    },
  );

  /**
   * BDD Scenario
   * Given: the sensitive route's permission has the admin role attached.
   * When: a subject holding that role is authorized.
   * Then: the normal role intersection still grants access.
   */
  it("When: the caller holds the attached role Then: grants the read", async () => {
    (verify as jest.Mock).mockResolvedValueOnce({
      subject: { id: "subject-admin" },
    });

    const subjectsToRolesService = {
      find: jest
        .fn()
        .mockResolvedValue([
          { subjectId: "subject-admin", roleId: "role-admin" },
        ]),
    };
    const service = new Service(
      createSubjectRepository({
        id: "subject-admin",
        tokensValidAfter: null,
      }) as any,
      {
        permission: createPermissionService({
          permission: {
            id: "permission-identities-count",
            type: "HTTP",
            method: "GET",
            path: "/api/rbac/identities/count",
          },
        }) as any,
        rolesToPermissions: {
          find: jest.fn().mockResolvedValue([
            {
              permissionId: "permission-identities-count",
              roleId: "role-admin",
            },
          ]),
        } as any,
        subjectsToRoles: subjectsToRolesService as any,
      },
    );

    await expect(
      service.execute({
        permission: {
          route: "/api/rbac/identities/count",
          method: "GET",
          type: "HTTP",
        },
        authorization: { value: "jwt-admin" },
      }),
    ).resolves.toEqual({ ok: true, public: false });
  });

  /**
   * BDD Scenario
   * Given: a subject that holds no role granting the route, and a root
   *        permission reserved for another role.
   * When: the subject requests the sensitive route.
   * Then: it is refused and the root-permission fallback does not rescue it.
   */
  it("When: the caller holds another role Then: the root fallback does not rescue it", async () => {
    (verify as jest.Mock).mockResolvedValueOnce({
      subject: { id: "subject-member" },
    });

    const service = new Service(
      createSubjectRepository({
        id: "subject-member",
        tokensValidAfter: null,
      }) as any,
      {
        permission: createPermissionService({
          permission: {
            id: "permission-subjects-find",
            type: "HTTP",
            method: "GET",
            path: "/api/rbac/subjects",
          },
          rootPermission: { id: "permission-root", path: "*", method: "*" },
        }) as any,
        rolesToPermissions: {
          find: jest.fn(async (props?: any) => {
            const permissionId = props?.params?.filters?.and?.[0]?.value;

            return permissionId === "permission-root"
              ? [{ permissionId, roleId: "role-admin" }]
              : [];
          }),
        } as any,
        subjectsToRoles: {
          find: jest
            .fn()
            .mockResolvedValue([
              { subjectId: "subject-member", roleId: "role-user" },
            ]),
        } as any,
      },
    );

    await expect(
      service.execute({
        permission: {
          route: "/api/rbac/subjects",
          method: "GET",
          type: "HTTP",
        },
        authorization: { value: "jwt-member" },
      }),
    ).rejects.toThrow("Permission error");
  });

  /**
   * BDD Scenario
   * Given: a project permission service that removes a route from the list.
   * When: an anonymous request hits that route.
   * Then: it is allowed, so the startup-layer override is the working seam.
   */
  it("When: the project reopens the route Then: honors the startup override", async () => {
    const permissionService = createPermissionService({
      permission: {
        id: "permission-roles-find",
        type: "HTTP",
        method: "GET",
        path: "/api/rbac/roles",
      },
    });
    permissionService.isSensitiveRoute = async (route: string) => {
      return route !== "/api/rbac/roles";
    };

    const service = new Service(createSubjectRepository() as any, {
      permission: permissionService as any,
      rolesToPermissions: { find: jest.fn().mockResolvedValue([]) } as any,
      subjectsToRoles: { find: jest.fn() } as any,
    });

    await expect(
      service.execute({
        permission: { route: "/api/rbac/roles", method: "GET", type: "HTTP" },
        authorization: {},
      }),
    ).resolves.toEqual({ ok: true, public: true });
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
   * Given: an authorized token whose subject's revocation mark is cached,
   * and a logout that then writes the mark.
   * When: the cache entry is invalidated and the token is presented again.
   * Then: the new mark is read and the token is refused within the cache
   * lifetime.
   */
  it("When: logout invalidates the cached mark Then: the next request reads it and refuses the token", async () => {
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
    service.invalidateSubjectRevocationCache("subject-logout");

    await expect(authorize(service, "jwt-logout")).rejects.toThrow(
      "Authentication error. Token revoked",
    );
    expect(subjectRepository.findFirstByField).toHaveBeenCalledTimes(2);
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

describe("roleless Chat access", () => {
  const chat = "/api/social/chats/11111111-1111-4111-8111-111111111111";
  const otherChat = "/api/social/chats/22222222-2222-4222-8222-222222222222";
  it.each([
    ["/api/social/chats", "/api/social/chats", false],
    [chat, chat, true],
    [otherChat, "/api/social/chats/[social.chats.id]", false],
    [
      "/api/social/profiles-to-file-storage-module-files",
      "/api/social/profiles-to-file-storage-module-files",
      false,
    ],
  ] as const)(
    "checks the resolved grant before authorizing %s",
    async (route, permissionPath, allowed) => {
      const service = new Service(createSubjectRepository() as any, {
        permission: createPermissionService({
          permission: { id: "roleless", path: permissionPath },
        }) as any,
        rolesToPermissions: { find: jest.fn().mockResolvedValue([]) } as any,
        subjectsToRoles: { find: jest.fn() } as any,
      });
      const check = service.execute({
        permission: { route, method: "GET", type: "HTTP" },
        authorization: {},
      });
      if (allowed) {
        await expect(check).resolves.toEqual({ ok: true, public: true });
      } else {
        await expect(check).rejects.toThrow("Permission error.");
      }
    },
  );
});

it("keeps an ordinary Subject–Identity record grant out of provider association reads", async () => {
  const collection = "/api/rbac/subjects-to-identities";
  const itemGrant = {
    id: "identity-link-record-grant",
    type: "HTTP",
    method: "GET",
    path: collection + "/[identity-link-id]",
  };
  const wildcardGrant = {
    ...itemGrant,
    id: "general-get-grant",
    path: "*",
  };
  const permission = new PermissionService({} as never);
  permission.invalidateRouteResolutionCache();
  permission.find = jest.fn(async ({ params }: FindServiceProps = {}) => {
    const filters = params?.filters?.and ?? [];
    return [itemGrant, wildcardGrant].filter((row) =>
      filters.every(({ column, method, value }) => {
        const field = Reflect.get(row, column);
        if (method === "like") {
          return typeof field === "string" && field.includes(String(value));
        }
        return field === value;
      }),
    ) as Awaited<ReturnType<PermissionService["find"]>>;
  });

  const actor = "sign-in-member-with-identity-record-grant";
  (verify as jest.Mock).mockResolvedValue({ subject: { id: actor } });
  const service = new Service(
    createSubjectRepository({ tokensValidAfter: null }) as never,
    {
      permission,
      rolesToPermissions: {
        find: jest
          .fn()
          .mockResolvedValue([{ roleId: "member-with-record-grant" }]),
      },
      subjectsToRoles: {
        find: jest
          .fn()
          .mockResolvedValue([{ roleId: "member-with-record-grant" }]),
      },
    },
  );

  const canRead = (suffix: string) =>
    service.execute({
      permission: { route: collection + suffix, method: "GET", type: "HTTP" },
      authorization: { value: "identity-relation-member-token" },
    });

  await expect(
    canRead("/00000000-0000-4000-8000-000000000448"),
  ).resolves.toEqual({ ok: true, public: false });
  await expect(canRead("/admin-records?limit=1")).rejects.toThrow(
    "Permission error.",
  );
  permission.invalidateRouteResolutionCache();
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
        ]),
      );
      expect(
        controller.httpRoutes.some(({ path }) => path === "/admin-records"),
      ).toBe(false);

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
        ]),
      );
      expect(
        controller.httpRoutes.some(({ path }) => path === "/admin-records"),
      ).toBe(false);
    });
  },
);
describe.each([
  ...administrativeControllers.map(([route]) => route),
  ...relationAdministrativeControllers.map(([route]) => route),
  "/api/rbac/subjects-to-identities",
  "/api/billing/wallets",
  "/api/rbac/executions-to-billing-module-transactions",
  "/api/rbac/executions-to-social-module-messages",
])("ordinary reads of %s", (collection) => {
  it.each([
    ["anonymous", undefined, undefined, "exact", true, true],
    ["ordinary subject", "member", undefined, "exact", true, true],
    ["missing permission", "member", undefined, "missing", false, false],
    ["unrelated grant", "member", "auditor", "exact", false, false],
    ["explicit grant", "auditor", "auditor", "exact", true, false],
    ["root", "operator", "operator", "root", true, false],
  ] as const)(
    "applies GET and HEAD grants for %s",
    async (name, actorRole, grantedRole, mode, allowed, publicRead) => {
      const actor = collection + name;
      (verify as jest.Mock).mockResolvedValue({ subject: { id: actor } });
      registerRecordRoute(collection);
      const route = collection;
      const permission = {
        id: "grant-" + actor,
        path: mode === "root" ? "*" : route,
      };
      const service = new Service(
        createSubjectRepository({ tokensValidAfter: null }) as any,
        {
          permission: createPermissionService(
            mode === "root"
              ? { rootPermission: permission }
              : mode === "missing"
                ? {}
                : { permission },
          ) as any,
          rolesToPermissions: {
            find: jest
              .fn()
              .mockResolvedValue(grantedRole ? [{ roleId: grantedRole }] : []),
          } as any,
          subjectsToRoles: {
            find: jest
              .fn()
              .mockResolvedValue(actorRole ? [{ roleId: actorRole }] : []),
          } as any,
        },
      );
      for (const method of ["GET", "HEAD"]) {
        const check = service.execute({
          permission: { type: "HTTP", method, route },
          authorization: { value: actorRole ? "jwt-" + actor : undefined },
        });
        if (allowed) {
          await expect(check).resolves.toEqual({
            ok: true,
            public: publicRead,
          });
        } else {
          await expect(check).rejects.toThrow("Permission error.");
        }
      }
    },
  );
});

describe("catalogue write permissions", () => {
  const id = "00000000-0000-4000-8000-000000000414";
  it.each([
    ["explicit", "/api/ecommerce/stores", "admin", "admin", true],
    ["wildcard", "/api/ecommerce/products", "admin", "admin", true],
    ["unrelated role", "/api/ecommerce/attributes", "buyer", "admin", false],
    [
      "role-less permission",
      "/api/ecommerce/stores-to-products",
      "buyer",
      undefined,
      false,
    ],
    [
      "anonymous",
      "/api/rbac/subjects-to-ecommerce-module-products",
      undefined,
      "admin",
      false,
    ],
  ] as const)(
    "checks the %s grant for direct catalogue writes",
    async (grant, resource, actorRole, permissionRole, allowed) => {
      const actor = `catalogue-${grant}`;
      (verify as jest.Mock).mockResolvedValue({ subject: { id: actor } });
      const permission = { id: `grant-${actor}`, path: resource };
      const service = new Service(
        createSubjectRepository({ tokensValidAfter: null }) as any,
        {
          permission: createPermissionService(
            grant === "wildcard"
              ? { rootPermission: { ...permission, method: "*", path: "*" } }
              : { permission },
          ) as any,
          rolesToPermissions: {
            find: jest
              .fn()
              .mockResolvedValue(
                permissionRole ? [{ roleId: permissionRole }] : [],
              ),
          } as any,
          subjectsToRoles: {
            find: jest
              .fn()
              .mockResolvedValue(actorRole ? [{ roleId: actorRole }] : []),
          } as any,
        },
      );
      for (const [method, suffix] of [
        ["POST", ""],
        ["PATCH", `/${id}`],
        ["DELETE", `/${id}`],
      ]) {
        const check = service.execute({
          permission: { type: "HTTP", method, route: resource + suffix },
          authorization: { value: actorRole ? `jwt-${actor}` : undefined },
        });
        if (allowed) {
          await expect(check).resolves.toEqual({ ok: true, public: false });
        } else {
          await expect(check).rejects.toThrow("Permission error.");
        }
      }
    },
  );
  it("preserves wildcard admin access to Subject catalogue operations, reads and other modules", async () => {
    (verify as jest.Mock).mockResolvedValue({
      subject: { id: "catalogue-admin-allowed" },
    });
    const service = new Service(
      createSubjectRepository({ tokensValidAfter: null }) as any,
      {
        permission: createPermissionService({
          rootPermission: {
            id: "catalogue-admin-root-allowed",
            method: "*",
            path: "*",
          },
        }) as any,
        rolesToPermissions: {
          find: jest
            .fn()
            .mockResolvedValue([{ roleId: "catalogue-role-admin-allowed" }]),
        } as any,
        subjectsToRoles: {
          find: jest
            .fn()
            .mockResolvedValue([{ roleId: "catalogue-role-admin-allowed" }]),
        } as any,
      },
    );
    await expect(
      service.execute({
        permission: {
          type: "HTTP",
          method: "POST",
          route: `/api/rbac/subjects/ecommerce-module/orders/payment-intents/${id}/providers/dummy`,
        },
        authorization: { value: "catalogue-admin-allowed-jwt" },
      }),
    ).rejects.toThrow("This operation requires the operator credential");
    await expect(
      service.execute({
        permission: {
          type: "HTTP",
          method: "POST",
          route: "/api/file-storage/files/private",
        },
        authorization: { value: "catalogue-admin-allowed-jwt" },
      }),
    ).rejects.toThrow("This operation requires the operator credential");
    for (const collection of [
      "social/chats",
      "social/threads",
      "social/chats-to-threads",
      "social/profiles-to-chats",
      "social/chats-to-file-storage-module-files",
      "social/messages-to-file-storage-module-files",
      "social/chats-to-messages",
      "social/threads-to-messages",
      "rbac/subjects-to-social-module-profiles",
      "rbac/subjects-to-social-module-chats",
      "rbac/subjects-to-file-storage-module-files",
    ]) {
      registerRecordRoute("/api/" + collection);
      for (const [method, suffix] of [
        ["POST", ""],
        ["POST", "/bulk"],
        ["PATCH", "/bulk"],
        ["POST", "/find-or-create"],
        ["PATCH", "/" + id],
        ["DELETE", "/" + id],
      ]) {
        await expect(
          service.execute({
            permission: {
              type: "HTTP",
              method,
              route: "/api/" + collection + suffix,
            },
            authorization: { value: "catalogue-admin-allowed-jwt" },
          }),
        ).resolves.toEqual({ ok: true, public: false });
      }
    }
    for (const [method, route] of [
      ["PATCH", `/api/rbac/subjects/${id}/social-module/chats/${id}`],
      ["POST", `/api/rbac/subjects/${id}/social-module/chats/${id}/threads`],
      ["GET", `/api/social/chats/${id}`],
      ["DELETE", `/api/social/profiles/${id}`],
      [
        "POST",
        "/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook",
      ],
      ["POST", "/api/billing/payment-intents"],
      ["PATCH", `/api/billing/payment-intents/${id}`],
      ["POST", `/api/rbac/subjects/${id}/ecommerce-module/catalogue-mutations`],
      ["GET", `/api/ecommerce/attributes/${id}`],
      ["POST", `/api/ecommerce/stores-to-products/${id}/quote`],
      ["POST", `/api/ecommerce/stores-to-products/${id}/address-suggestions`],
      ["PATCH", `/api/blog/articles/${id}`],
    ]) {
      await expect(
        service.execute({
          permission: { type: "HTTP", method, route },
          authorization: { value: "catalogue-admin-allowed-jwt" },
        }),
      ).resolves.toEqual({ ok: true, public: false });
    }
  });
});

it("leaves provider webhook notifications outside the central operator-only policy", async () => {
  const permissionService = createPermissionService({
    permission: {
      id: "operator-policy-public-webhook",
      type: "HTTP",
      method: "POST",
      path: "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
    },
  });
  const service = new Service(createSubjectRepository() as any, {
    permission: permissionService as any,
    rolesToPermissions: { find: jest.fn().mockResolvedValue([]) } as any,
    subjectsToRoles: { find: jest.fn().mockResolvedValue([]) } as any,
  });
  await expect(
    service.execute({
      permission: {
        type: "HTTP",
        method: "POST",
        route:
          "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
      },
      authorization: {},
    }),
  ).resolves.toEqual({ ok: true, public: true });
  expect(permissionService.resolveByRoute).toHaveBeenCalledWith({
    permission: {
      type: "HTTP",
      method: "POST",
      route:
        "/api/rbac/subjects/ecommerce-module/orders/payment-intents/stripe/webhook",
    },
  });
});

it("uses explicit permissions and current assignments for protected ordinary CRUD, while preserving the operator-only command", async () => {
  const collection = "/api/social/chats";
  registerRecordRoute(collection);
  const id = "00000000-0000-4000-8000-000000000075";
  const row = `${collection}/${id}`;
  const actor = "record-access-actor";
  const issuedAt = Math.floor(Date.now() / 1000);
  (verify as jest.Mock).mockResolvedValue({
    subject: { id: actor },
    iat: issuedAt,
  });
  const repository = createSubjectRepository({ tokensValidAfter: null });
  const roleLinks = { find: jest.fn().mockResolvedValue([]) };
  const memberships = {
    find: jest.fn().mockResolvedValue([{ roleId: "writer" }]),
  };
  const permission = createPermissionService({});
  const service = new Service(repository as any, {
    permission,
    rolesToPermissions: roleLinks as any,
    subjectsToRoles: memberships as any,
  });
  const check = (method: string, route: string, token?: string) =>
    service.execute({
      permission: { type: "HTTP", method, route },
      authorization: { value: token },
    });
  const resolve = (path?: string, method = "PATCH", root = false) => {
    const rule = path ? { id: "rule", type: "HTTP", method, path } : undefined;
    jest.mocked(permission.resolveByRoute).mockResolvedValue({
      permission: root ? undefined : (rule as any),
      rootPermission: root ? (rule as any) : undefined,
      permissionsToBillingModuleCurrencies: [],
    });
  };

  resolve(collection, "POST");
  await expect(check("POST", collection)).resolves.toEqual({
    ok: true,
    public: true,
  });
  resolve(row);
  await expect(check("PATCH", row)).resolves.toEqual({
    ok: true,
    public: true,
  });
  resolve(`${collection}/[social.chats.id]`);
  await expect(check("PATCH", row)).rejects.toThrow("Permission error");
  roleLinks.find.mockResolvedValue([{ roleId: "writer" }]);
  await expect(check("PATCH", row, "record-token")).resolves.toEqual({
    ok: true,
    public: false,
  });
  memberships.find.mockResolvedValue([]);
  await expect(check("PATCH", row, "record-token")).rejects.toThrow(
    "Permission error",
  );
  memberships.find.mockResolvedValue([{ roleId: "writer" }]);
  resolve(undefined);
  await expect(check("PATCH", row, "record-token")).rejects.toThrow(
    "Permission error",
  );
  resolve("*", "*", true);
  await expect(check("PATCH", row, "record-token")).resolves.toEqual({
    ok: true,
    public: false,
  });
  await expect(
    check("POST", "/api/file-storage/files/private", "record-token"),
  ).rejects.toThrow("operator credential");
  repository.findFirstByField.mockResolvedValue({
    tokensValidAfter: new Date((issuedAt + 1) * 1000),
  });
  await expect(check("PATCH", row, "record-token")).rejects.toThrow(
    "Token revoked",
  );
});
