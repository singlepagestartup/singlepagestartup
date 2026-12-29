import { Service } from "./index";
const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
function fixture() {
  const dependencies = {
    permission: {
      find: jest.fn(),
    },
    rolesToPermissions: {
      restrictedPermissionIds: jest.fn(async () => new Set<string>()),
    },
    activeIds: jest.fn(async (_resource: string, ids: string[]) => ids),
  };
  return { dependencies, service: new Service(dependencies as any) };
}
it("selects only exact roleless GET resource grants", async () => {
  const { dependencies, service } = fixture();
  dependencies.permission.find.mockResolvedValue([
    { id: "public", variant: "hidden", path: "/api/custom/items/" + first },
    { id: "private", path: "/api/custom/items/" + second },
    { id: "template", path: "/api/custom/items/[custom.items.id]" },
    { id: "other", path: "/api/custom/items-extra/" + first },
    { id: "nested", path: "/api/custom/items/" + first + "/files/" + second },
  ]);
  dependencies.rolesToPermissions.restrictedPermissionIds.mockResolvedValue(
    new Set(["private"]),
  );
  expect(await service.execute({ resource: "/api/custom/items" })).toEqual([
    first,
  ]);
});
it("discovers an explicitly published role without granting access to the collection", async () => {
  const { dependencies, service } = fixture();
  dependencies.permission.find.mockResolvedValue([
    { id: "list", path: "/api/rbac/roles" },
    { id: "role", path: "/api/rbac/roles/" + first },
    { id: "count", path: "/api/rbac/roles/count" },
  ]);
  expect(await service.execute({ resource: "/api/rbac/roles" })).toEqual([
    first,
  ]);
});
it("paginates permission candidates and excludes revoked bindings before publishing an ID", async () => {
  const { dependencies, service } = fixture();
  dependencies.permission.find
    .mockResolvedValueOnce(
      Array.from({ length: 100 }, (_, i) => ({
        id: String(i),
        path: "/api/custom/items/[mask]",
      })),
    )
    .mockResolvedValueOnce([
      { id: "public", variant: "hidden", path: "/api/custom/items/" + first },
    ]);
  dependencies.rolesToPermissions.restrictedPermissionIds.mockResolvedValue(
    new Set(["public"]),
  );
  expect(await service.execute({ resource: "/api/custom/items" })).toEqual([]);
  expect(dependencies.permission.find).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      params: expect.objectContaining({ offset: 100 }),
    }),
  );
});
it("omits a deleted record even when its public permission remains", async () => {
  const { dependencies, service } = fixture();
  dependencies.permission.find.mockResolvedValue([
    { id: "old", path: "/api/custom/items/" + first },
    { id: "live", path: "/api/custom/items/" + second },
  ]);
  dependencies.activeIds.mockResolvedValue([second]);
  expect(await service.execute({ resource: "/api/custom/items" })).toEqual([
    second,
  ]);
});
it.each([
  "https://example.test/api/items",
  "/api/custom/items?all=1",
  "/api/custom/[items]",
])("rejects a non-resource path before reading data: %s", async (resource) => {
  const { dependencies, service } = fixture();
  await expect(service.execute({ resource })).rejects.toThrow(
    "Validation error",
  );
  expect(dependencies.permission.find).not.toHaveBeenCalled();
});
