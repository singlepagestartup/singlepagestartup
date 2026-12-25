/**
 * BDD Suite: a permission keeps its audience across installations.
 * Given a grant restricted to one role, when the recipient remaps its ID,
 * then an absent or extra role aborts the import before access can change.
 */
import type { ISeedResult } from "@sps/shared-backend-api";
import { Repository as Roles } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";

it("rejects missing and extra role assignments before granting access", async () => {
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
