import { ProtectedFile } from "./protected-file";

function fixture(owner: boolean) {
  const ownership = jest
    .fn()
    .mockResolvedValue(owner ? [{ id: "owner-link" }] : []);
  const findById = jest.fn().mockResolvedValue({ id: "file", name: "proof" });
  const permission = jest.fn().mockResolvedValue([{ id: "permission" }]);
  const roles = jest.fn().mockResolvedValue([{ roleId: "member" }]);
  const links = jest.fn().mockResolvedValue([{ roleId: "reader" }]);
  const service = new ProtectedFile({
    modules: {
      fileStorage: { file: { privateContent: { findById } } },
    },
    module: {
      subjectsToFileStorageModuleFiles: { find: ownership },
      role: {
        module: {
          subjectsToFileStorageModuleFiles: { find: ownership },
          permission: { find: permission },
          rolesToPermissions: { find: links },
        },
      },
      subjectsToRoles: { find: roles },
    },
  } as unknown as ConstructorParameters<typeof ProtectedFile>[0]);
  return { service, findById, ownership, permission, roles };
}

it("reads the owner's file after checking its identity", async () => {
  const f = fixture(true);
  await expect(
    f.service.content("owner", "file", "GET"),
  ).resolves.toMatchObject({ id: "file" });
  expect(f.ownership).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          { column: "subjectId", method: "eq", value: "owner" },
          { column: "fileStorageModuleFileId", method: "eq", value: "file" },
          { column: "variant", method: "eq", value: "owner" },
        ],
      },
      limit: 1,
    },
  });
  expect(f.permission).not.toHaveBeenCalled();
});

it("does not read bytes for a bystander with no matching grant", async () => {
  const f = fixture(false);
  f.permission.mockResolvedValue([]);
  await expect(f.service.content("bystander", "file", "GET")).rejects.toThrow(
    "Not Found",
  );
  expect(f.findById).not.toHaveBeenCalled();
});

it("does not serve public files through the protected reader", async () => {
  const f = fixture(true);
  f.findById.mockResolvedValue(null);
  await expect(
    f.service.content("owner", "public-file", "GET"),
  ).rejects.toThrow("Not Found");
});

it.each(["admin", "agent"])(
  "requires the %s subject's exact method and file grant",
  async (subjectId) => {
    const f = fixture(false);
    await expect(f.service.content(subjectId, "file", "HEAD")).rejects.toThrow(
      "Not Found",
    );
    expect(f.findById).not.toHaveBeenCalled();
    expect(f.permission).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: "HEAD" },
            {
              column: "path",
              method: "eq",
              value: `/api/rbac/subjects/${subjectId}/file-storage-module/files/file/content`,
            },
          ],
        },
      },
    });
    f.roles.mockResolvedValue([{ roleId: "reader" }]);
    await expect(
      f.service.content(subjectId, "file", "HEAD"),
    ).resolves.toMatchObject({ id: "file" });
  },
);
