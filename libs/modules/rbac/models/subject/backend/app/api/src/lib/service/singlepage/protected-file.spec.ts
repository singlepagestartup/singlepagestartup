/**
 * BDD Suite: Current, personal and chat file grants.
 * Given: a protected File, a signed-in Subject and explicit role links.
 * When: a reader requests the content, changes method, or loses the grant.
 * Then: only the exact live permission or ownership opens the protected stream.
 */
import { Service as ProtectedContent } from "../startup/protected-content";
import { Service as ProtectedFile } from "../startup/protected-file";
import { Service as Attachments } from "../startup/social-module/chat/attachments";

function fixture(owner = false, variant = "protected") {
  const metadataByIds = jest
    .fn()
    .mockResolvedValue([{ id: "file", variant, privateDigest: "digest" }]);
  const stream = jest.fn().mockResolvedValue(new Response(null));
  const ownership = jest
    .fn()
    .mockResolvedValue(owner ? [{ id: "owner-link" }] : []);
  const permission = jest.fn().mockResolvedValue([{ id: "permission" }]);
  const roles = jest.fn().mockResolvedValue([{ roleId: "member" }]);
  const links = jest.fn().mockResolvedValue([{ roleId: "reader" }]);
  const identities = jest.fn().mockResolvedValue([{ id: "identity" }]);
  const me = jest.fn().mockResolvedValue({ id: "subject", variant: "default" });
  const subject = {
    me,
    modules: {
      blog: {
        articlesToFileStorageModuleFiles: {
          isPublicationAttachment: jest.fn().mockResolvedValue(false),
        },
      },
      fileStorage: {
        file: {
          privateContent: { metadataByIds },
          privateContentResponse: stream,
        },
      },
    },
    module: {
      subjectsToIdentities: { find: identities },
      subjectsToFileStorageModuleFiles: { find: ownership },
      role: {
        module: {
          permission: { find: permission },
          rolesToPermissions: { find: links },
        },
      },
      subjectsToRoles: { find: roles },
    },
  } as unknown as ConstructorParameters<typeof ProtectedFile>[0];
  const access = new ProtectedContent(subject);
  const service = new ProtectedFile(
    Object.assign(subject, { protectedContent: access }),
  );
  const read = (subjectId: string, method = "GET", current = false) =>
    service.content({
      subjectId,
      fileId: "file",
      current,
      request: new Request("http://localhost/content", { method }),
    });
  return {
    service,
    access,
    read,
    stream,
    metadataByIds,
    ownership,
    permission,
    roles,
    links,
    identities,
    me,
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

it("checks the exact owner link and binds the opened file to its metadata", async () => {
  const f = fixture(true);
  await f.read("owner");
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
  expect(f.stream).toHaveBeenCalledWith({
    id: "file",
    variant: "protected",
    digest: "digest",
    request: expect.any(Request),
  });
});

it("does not turn a personal owner link into a shared role grant", async () => {
  const f = fixture(true);
  await expect(f.read("owner", "GET", true)).rejects.toThrow("Not Found");
  expect(f.ownership).not.toHaveBeenCalled();
  expect(f.stream).not.toHaveBeenCalled();
});

it("refuses a public record and a file without an explicit grant", async () => {
  const f = fixture();
  f.metadataByIds.mockResolvedValueOnce([]);
  await expect(f.read("member")).rejects.toThrow("Not Found");
  f.permission.mockResolvedValue([]);
  await expect(f.read("member")).rejects.toThrow("Not Found");
  expect(f.stream).not.toHaveBeenCalled();
});

it.each(["admin", "agent"])(
  "requires an exact personal HEAD grant for %s",
  async (id) => {
    const f = fixture();
    await expect(f.read(id, "HEAD")).rejects.toThrow("Not Found");
    expect(f.stream).not.toHaveBeenCalled();
    expect(f.permission).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: "HEAD" },
            {
              column: "path",
              method: "eq",
              value: `/api/rbac/subjects/${id}/file-storage-module/files/file/content`,
            },
          ],
        },
      },
    });
    f.roles.mockResolvedValue([{ roleId: "reader" }]);
    await f.read(id, "HEAD");
    expect(f.stream).toHaveBeenCalledTimes(1);
  },
);

it("shares one file path across subjects and rechecks both role edges", async () => {
  const f = fixture();
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  await f.read("alice", "GET", true);
  await f.read("bob", "GET", true);
  for (const [args] of f.permission.mock.calls) {
    expect(args.params.filters.and).toEqual([
      { column: "type", method: "eq", value: "HTTP" },
      { column: "method", method: "eq", value: "GET" },
      {
        column: "path",
        method: "eq",
        value: "/api/rbac/subjects/me/file-storage-module/files/file/content",
      },
    ]);
  }
  f.roles.mockResolvedValueOnce([]);
  await expect(f.read("alice", "GET", true)).rejects.toThrow("Not Found");
  f.links.mockResolvedValue([]);
  await expect(f.read("bob", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(2);
});

it("requires a selected product role even if the role reader returns a wider set", async () => {
  const f = fixture();
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  const check = (roles: string[]) =>
    f.access.hasGrant("subject", "/content", "GET", true, roles);
  await expect(check([])).resolves.toBe(false);
  expect(f.permission).not.toHaveBeenCalled();
  await expect(check(["basic", "advanced"])).resolves.toBe(false);
  await expect(check(["basic", "reader"])).resolves.toBe(true);
});

it("denies a shared grant with a project-specific condition", async () => {
  const f = fixture();
  f.links.mockResolvedValue([
    { roleId: "member", condition: "active-subscription" },
  ]);
  await expect(f.read("member", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).not.toHaveBeenCalled();
});

it("requires a registered identity for the shared path and rejects hidden accounts", async () => {
  const f = fixture();
  f.identities.mockResolvedValue([]);
  await expect(f.access.isAuthenticated("guest", true)).resolves.toBe(false);
  f.me.mockResolvedValue({ id: "subject", variant: "hidden" });
  await expect(f.access.currentSubjectId("access")).resolves.toBeUndefined();
});

it("does not grant a course role access to another private domain", async () => {
  const f = fixture(true, "knowledge-material");
  await expect(f.read("owner", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).not.toHaveBeenCalled();
});

it("checks live membership for a chat file even for an owner with a role", async () => {
  const canRead = jest
    .spyOn(Attachments.prototype, "canRead")
    .mockResolvedValueOnce(true)
    .mockResolvedValue(false);
  const f = fixture(true, "chat-attachment");
  await f.read("member", "GET", true);
  await expect(f.read("member", "GET", true)).rejects.toThrow("Not Found");
  await expect(f.read("member", "GET")).rejects.toThrow("Not Found");
  expect(canRead).toHaveBeenCalledWith("member", "file");
  expect(f.permission).not.toHaveBeenCalled();
  expect(f.stream).toHaveBeenCalledTimes(1);
});
