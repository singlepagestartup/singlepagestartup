import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Service } from ".";
import type { Service as Permission } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import type { Service as RolesToPermissions } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";

describe("public permission defaults", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "permission-defaults-"));
    await Promise.all(
      ["permissions", "roles", "billing"].map((name) =>
        mkdir(join(directory, name)),
      ),
    );
  });
  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  function write(name: string, id: string, row: object) {
    return writeFile(join(directory, name, id + ".json"), JSON.stringify(row));
  }

  function repository(name: string) {
    return {
      configuration: {
        repository: {
          seed: { active: true },
          dump: { directory: join(directory, name) },
        },
      },
    };
  }

  interface IPermissionRow {
    id: string;
    method: string;
    path: string;
    type: string;
  }

  interface IPermissionLink {
    permissionId: string;
  }

  function createService(
    props: {
      installed?: IPermissionRow[];
      roleLinks?: IPermissionLink[];
      billingLinks?: IPermissionLink[];
    } = {},
  ) {
    const permission = {
      repository: repository("permissions"),
      module: {
        permissionsToBillingModuleCurrencies: {
          repository: repository("billing"),
          find: async () => props.billingLinks ?? [],
        },
      },
      find: async () => props.installed ?? [],
    };
    return new Service(
      permission as unknown as Permission,
      {
        repository: repository("roles"),
        restrictedPermissionIds: async () =>
          new Set(props.roleLinks?.map(({ permissionId }) => permissionId)),
      } as unknown as RolesToPermissions,
    );
  }

  it("offers missing public defaults and preserves configured, protected and record-specific grants", async () => {
    const routes = [
      "/api/demo/new",
      "/api/demo/installed",
      "/api/demo/paid",
      "/api/demo/restricted/:uuid",
      "/api/demo/restricted/[demo.id]",
      "/api/demo/linked-role/[demo.id]",
      "/api/demo/linked-billing",
      "/api/demo/11111111-1111-4111-8111-111111111111",
      "*",
      "/api/demo/*",
      "/demo/legacy",
      "/api/demo/trash",
      "/api/demo/trash/:uuid/restore",
      "/api/demo/trash/:uuid",
      "/api/demo/cascade/:uuid",
    ];
    for (const [id, path] of routes.entries()) {
      await write("permissions", String(id), {
        id: String(id),
        type: "HTTP",
        method: path.includes("/cascade/") ? "DELETE" : "GET",
        path,
      });
    }
    await write("permissions", "method-wildcard", {
      id: "method-wildcard",
      type: "HTTP",
      method: "*",
      path: "/api/demo/any-method",
    });
    await write("permissions", "other-type", {
      id: "other-type",
      type: "OTHER",
      method: "GET",
      path: "/api/demo/other-type",
    });
    await write("billing", "paid", { permissionId: "2" });
    await write("roles", "admin", { permissionId: "3" });
    const result = await createService({
      installed: [
        {
          id: "installed-public",
          type: "HTTP",
          method: "GET",
          path: "/api/demo/installed",
        },
        {
          id: "installed-role",
          type: "HTTP",
          method: "GET",
          path: "/api/demo/linked-role/:uuid",
        },
        {
          id: "installed-paid",
          type: "HTTP",
          method: "GET",
          path: "/api/demo/linked-billing",
        },
      ],
      roleLinks: [{ permissionId: "installed-role" }],
      billingLinks: [{ permissionId: "installed-paid" }],
    }).execute();
    expect(result).toEqual([
      {
        type: "HTTP",
        method: "GET",
        path: "/api/demo/installed",
        configured: true,
      },
      { type: "HTTP", method: "GET", path: "/api/demo/new", configured: false },
    ]);
  });

  it("selects defaults by their data and permission links regardless of business module", async () => {
    const publicDefaults = [
      ["GET", "/api/knowledge/chunks"],
      ["GET", "/api/rbac/identities"],
      ["HEAD", "/api/file-storage/files/private"],
    ];
    for (const [index, [method, path]] of publicDefaults.entries()) {
      await write("permissions", String(index), {
        id: String(index),
        method,
        path,
        type: "HTTP",
      });
    }
    expect(await createService().execute()).toEqual(
      expect.arrayContaining(
        publicDefaults.map(([method, path]) => ({
          method,
          path,
          type: "HTTP",
          configured: false,
        })),
      ),
    );
    expect(await createService().execute()).toHaveLength(publicDefaults.length);

    await write("roles", "custom-role", { permissionId: "0" });
    await write("billing", "custom-price", { permissionId: "2" });
    expect(await createService().execute()).toEqual([
      {
        method: "GET",
        path: "/api/rbac/identities",
        type: "HTTP",
        configured: false,
      },
    ]);
  });

  it("fails closed when a restriction snapshot is unreadable", async () => {
    await write("roles", "invalid", {});
    await expect(createService().execute()).rejects.toThrow(
      "Invalid permission link",
    );
  });
});
