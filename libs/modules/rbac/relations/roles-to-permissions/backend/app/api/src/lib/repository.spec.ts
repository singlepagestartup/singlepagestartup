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
const db = {
  select: () => ({
    from: (table: unknown) => {
      if (table === Product) {
        return { where: () => [{ id }] };
      }
      return table === Permission ? permissions : roles;
    },
  }),
};

async function dump(
  repository: { prototype: Pick<Permissions, "dump"> },
  rows: { id: string }[],
) {
  const directory = await mkdtemp(join(tmpdir(), "rbac-dump-"));
  try {
    const instance = Object.assign(Object.create(repository.prototype), {
      configuration: {
        repository: { seed: {}, dump: { active: true, directory } },
      },
      db,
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

it("stops export when a portable permission would lose its last role and become public", async () => {
  const assignments = [
    { id: "private", permissionId: "slug", roleId: "personal" },
    { id: "unrelated", permissionId: "template", roleId: "member" },
  ];
  await expect(dump(Grants, assignments)).rejects.toBeInstanceOf(Error);
});
