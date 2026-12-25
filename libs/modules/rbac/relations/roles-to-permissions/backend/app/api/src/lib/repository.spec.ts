/**
 * BDD Suite: portable RBAC exports.
 * Given: a project with templates, local HTTP grants, billing and product roles.
 * When: the repositories export their rows for another installation.
 * Then: the export omits local grants, personal roles and generated local roles.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { createAppAssembly, type ISeedResult } from "@sps/shared-backend-api";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as BillingGrant } from "@sps/rbac/relations/permissions-to-billing-module-currencies/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Repository as Permissions } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Repository as Roles } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import { Repository as Memberships } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/repository";
import { Repository as Prices } from "@sps/rbac/relations/permissions-to-billing-module-currencies/backend/app/api/src/lib/repository";
import { Repository as Products } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/app/api/src/lib/repository";
import { Repository as Grants } from "./repository";

const id = "abcd1234-0000-4000-8000-0123456789ab";
const subject = "/api/rbac/subjects/" + id;
const local = [
  { id: "removed", method: "GET", path: "/api/blog/articles/deleted" },
  { id: "restore", method: "POST", path: "/api/blog/articles/:uuid/restore" },
  { id: "destroy", method: "DELETE", path: "/api/blog/articles/:uuid/destroy" },
  { id: "identity", method: "PATCH", path: subject + "/identities/" + id },
  {
    id: "avatar",
    method: "POST",
    path: subject + "/social-module/profiles/[social.profiles.id]/avatar",
  },
  {
    id: "file",
    method: "GET",
    path: subject + "/file-storage-module/files/" + id + "/content",
  },
  {
    id: "artifact",
    method: "HEAD",
    path: subject + "/ecommerce-module/orders/" + id + "/work/artifacts/" + id,
  },
  {
    id: "chat",
    method: "DELETE",
    path: "/api/social/chats/" + id.toUpperCase(),
  },
].map((row) => ({ ...row, type: "HTTP" }));
const portable = [
  { id: "wildcard", type: "HTTP", method: "*", path: "*" },
  {
    id: "template",
    type: "HTTP",
    method: "PATCH",
    path: "/api/rbac/subjects/[rbac.subjects.id]/identities/:uuid",
  },
  {
    id: "slug",
    type: "HTTP",
    method: "GET",
    path: "/api/custom/items/name-" + id,
  },
  { id: "event", type: "event", method: "GET", path: subject },
];
const permissions = [...local, ...portable];
const portableRoles = [
  { id: "member", slug: "member" },
  { id: "subscriber", slug: "publication-product-" + id },
  { id: "named", slug: "subject-demo-profiles-owner" },
  { id: "custom", slug: "social-profile-" + id + "-knowledge-owner-extra" },
  {
    id: "malformed",
    slug: "subject-" + id.replaceAll("-", "0") + "-profiles-owner",
  },
].map((row) => ({ ...row, variant: "default" }));
const roles = [
  { id: "personal", slug: "private", variant: "personal" },
  {
    id: "profiles",
    slug: "subject-" + id + "-profiles-owner",
    variant: "default",
  },
  {
    id: "knowledge",
    slug: "social-profile-" + id.toUpperCase() + "-knowledge-owner",
    variant: "default",
  },
  { id: "artifact", slug: "order-work-artifact-" + id, variant: "default" },
  {
    id: "manager",
    slug: "store-employee-chat-" + id + "-profile-manager",
    variant: "default",
  },
  ...portableRoles,
];
interface IRestriction {
  roles?: {
    permissionId: string;
    slug: string;
    variant: string;
    deletedAt?: Date;
    roleDeletedAt?: Date;
  }[];
  prices?: {
    permissionId: string;
    deletedAt?: Date;
    currencyDeletedAt?: Date;
  }[];
}

function database(restrictions: IRestriction) {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === Product) {
          return { where: () => [{ id }] };
        }
        if (table === RoleGrant)
          return { innerJoin: () => restrictions.roles ?? [] };
        if (table === BillingGrant)
          return { innerJoin: () => restrictions.prices ?? [] };
        return table === Permission ? permissions : roles;
      },
    }),
  };
}

async function dump(
  repository: { prototype: Pick<Permissions, "dump"> },
  rows: { id: string }[],
  restrictions: IRestriction = {},
) {
  const directory = await mkdtemp(join(tmpdir(), "rbac-dump-"));
  try {
    const appAssembly = createAppAssembly();
    Permissions.configureRoleAudience(appAssembly, {
      inspect: Roles.permissionAudience,
      validate: Roles.validatePermissionAudience,
    });
    const instance = Object.assign(Object.create(repository.prototype), {
      configuration: {
        repository: { seed: {}, dump: { active: true, directory } },
      },
      db: database(restrictions),
      appAssembly,
      find: async () => rows,
    });
    const result = await instance.dump();
    return result.dumps;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

it("keeps transferable permissions and the matching role and currency links", async () => {
  const links = permissions.map(({ id }) => ({
    id,
    permissionId: id,
    roleId: "member",
  }));
  const retained = links.slice(local.length);
  expect(await dump(Permissions, permissions)).toEqual(portable);
  expect(await dump(Grants, links)).toEqual(retained);
  expect(await dump(Prices, links)).toEqual(retained);
});

it("keeps product roles and custom slugs while omitting personal and generated local roles and their links", async () => {
  const grant = ({ id }: { id: string }) => ({
    id,
    roleId: id,
    permissionId: "template",
  });
  const product = ({ id: roleId }: { id: string }) => ({
    id: roleId,
    roleId,
    ecommerceModuleProductId: id,
  });
  const membership = ({ id }: { id: string }) => ({
    id,
    roleId: id,
    subjectId: "customer",
  });
  expect(await dump(Roles, roles)).toEqual(portableRoles);
  expect(await dump(Grants, roles.map(grant))).toEqual(
    portableRoles.map(grant),
  );
  expect(await dump(Products, roles.map(product))).toEqual(
    portableRoles.map(product),
  );
  expect(await dump(Memberships, roles.map(membership))).toEqual(
    portableRoles.map(membership),
  );
});

it("keeps a subscriber's product assignment only while its product exists", async () => {
  const valid = {
    id: "active",
    roleId: "subscriber",
    ecommerceModuleProductId: id,
  };
  const removed = {
    id: "removed",
    roleId: "subscriber",
    ecommerceModuleProductId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  expect(await dump(Products, [valid, removed])).toEqual([valid]);
});

it("omits a private permission and all of its grants when the public projection cannot preserve the audience", async () => {
  const role = portableRoles[0];
  const restrictions = {
    roles: [
      { ...role, permissionId: "template", deletedAt: new Date() },
      { ...role, permissionId: "wildcard", roleDeletedAt: new Date() },
      { ...roles[0], permissionId: "slug" },
    ],
    prices: [{ permissionId: "event", currencyDeletedAt: new Date() }],
  };
  const links = portable.map(({ id }) => ({
    id,
    permissionId: id,
    roleId: role.id,
  }));
  expect(await dump(Permissions, permissions, restrictions)).toEqual([]);
  expect(await dump(Grants, links, restrictions)).toEqual([]);
  expect(await dump(Prices, links, restrictions)).toEqual([]);
});

it("stops export when a portable permission would lose its last role and become public", async () => {
  const assignments = [
    { id: "private", permissionId: "slug", roleId: "personal" },
    { id: "unrelated", permissionId: "template", roleId: "member" },
  ];
  await expect(dump(Grants, assignments)).rejects.toBeInstanceOf(Error);
});

it("checks mapped role assignments before committing a full permission import", async () => {
  const grant = {
    id: "local-link",
    roleId: "local-role",
    permissionId: "local-permission",
  };
  const current = [grant];
  const db = {
    select: () => ({ from: () => ({ where: () => current }) }),
  } as unknown as Roles["db"];
  const seeds: ISeedResult[] = [
    {
      module: "rbac",
      name: "role",
      type: "model",
      seeds: [{ dump: { id: "role" }, new: { id: grant.roleId } }],
    },
    {
      module: "rbac",
      name: "permission",
      type: "model",
      seeds: [
        {
          dump: { id: "permission", __audience: { roles: 1 } },
          new: { id: grant.permissionId },
        },
      ],
    },
    {
      module: "rbac",
      name: "roles-to-permissions",
      type: "relation",
      seeds: [
        {
          dump: { id: "link", roleId: "role", permissionId: "permission" },
          new: grant,
        },
      ],
    },
  ];
  await expect(
    Roles.validatePermissionAudience(db, seeds),
  ).resolves.toBeUndefined();
  await expect(
    Roles.validatePermissionAudience(db, seeds.slice(0, 2)),
  ).rejects.toThrow("Conflict error");
  current.push({ ...grant, id: "extra-link", roleId: "another-role" });
  await expect(Roles.validatePermissionAudience(db, seeds)).rejects.toThrow(
    "Conflict error",
  );
});
