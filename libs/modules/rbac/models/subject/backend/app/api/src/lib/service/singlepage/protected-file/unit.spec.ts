/**
 * BDD Suite: Current, personal and chat file grants.
 * Given: a protected File, a signed-in Subject and explicit role links.
 * When: a reader requests the content, changes method, or loses the grant.
 * Then: the exact live permission opens the protected stream, even for an owner.
 */
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { Service as IsAuthorized } from "../../startup/is-authorized";
import { Service as ProtectedContent } from "../../startup/protected-content";
import { Service as ProtectedFile } from "../../startup/protected-file";
import { Service as Attachments } from "../../startup/social-module/chat/attachments";

function fixture(owner = false, variant = "protected") {
  const metadataByIds = jest
    .fn()
    .mockResolvedValue([{ id: "file", variant, privateDigest: "digest" }]);
  const stream = jest.fn().mockResolvedValue(new Response(null));
  const ownership = jest.fn().mockImplementation(({ params }) => {
    const variant = params.filters.and.find(
      ({ column }: { column: string }) => column === "variant",
    )?.value;
    return owner && variant === "owner" ? [{ id: "owner-link" }] : [];
  });
  const placementsForFiles = jest
    .fn()
    .mockResolvedValue(
      variant === "publication-protected"
        ? [{ id: "placement", variant: "private" }]
        : [],
    );
  const articleOwners = jest.fn().mockResolvedValue([]);
  const permission = jest.fn().mockImplementation(({ permission }) => ({
    permission: {
      id: "permission",
      path: permission.route,
      method: permission.method,
      type: permission.type,
    },
    permissionsToBillingModuleCurrencies: [],
  }));
  const roles = jest.fn().mockResolvedValue([{ roleId: "member" }]);
  const links = jest
    .fn()
    .mockResolvedValue([{ permissionId: "permission", roleId: "reader" }]);
  const identities = jest.fn().mockResolvedValue([{ id: "identity" }]);
  const me = jest.fn().mockResolvedValue({ id: "subject", variant: "default" });
  const hasIndependentFileGrant = jest.fn().mockResolvedValue(false);
  const subject = {
    me,

    isAuthorizedService: new IsAuthorized({} as never, {
      permission: {
        resolveByRoute: permission,
        resolveRootPermission: jest.fn(),
      },
      rolesToPermissions: { find: links },
      subjectsToRoles: { assignmentsForAccess: roles },
    }),
    modules: {
      social: {
        messagesToFileStorageModuleFiles: {
          find: jest.fn().mockResolvedValue([]),
        },
      },
      blog: {
        articlesToFileStorageModuleFiles: {
          placementsForFiles,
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
      subjectsToBlogModuleArticles: { find: articleOwners },
    },
  } as unknown as ConstructorParameters<typeof ProtectedFile>[0];
  const access = Object.assign(new ProtectedContent(subject), {
    hasIndependentFileGrant,
  });
  if (variant !== "publication-protected")
    hasIndependentFileGrant.mockResolvedValue(true);
  const service = new ProtectedFile(
    Object.assign(subject, { protectedContent: access }),
  );
  const read = (subjectId: string, method = "GET", current = false) =>
    withConsistencyDatabase({} as never, () =>
      service.content({
        subjectId,
        fileId: "file",
        current,
        request: new Request("http://localhost/content", { method }),
      }),
    );
  return {
    service,
    access,
    hasIndependentFileGrant,
    read,
    stream,
    metadataByIds,
    ownership,
    placementsForFiles,
    articleOwners,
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

it("opens only the protected bytes matching the current file digest for its owner", async () => {
  const f = fixture(true);
  await expect(f.read("owner")).rejects.toThrow("Not Found");
  expect(f.ownership).not.toHaveBeenCalled();
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  const bytes = new Uint8Array([0x00, 0x80, 0xff]);
  const contents = new Map([["protected/file/digest", bytes]]);
  f.stream.mockImplementation(
    async ({ id, variant, digest, request }) =>
      new Response(
        request.method === "HEAD"
          ? null
          : contents.get(`${variant}/${id}/${digest}`),
      ),
  );

  const response = await f.read("owner");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);

  f.metadataByIds.mockResolvedValueOnce([
    { id: "file", variant: "protected", privateDigest: "replaced" },
  ]);
  const newer = new Uint8Array([0x00, 0x7f]);
  contents.set("protected/file/replaced", newer);
  const refreshed = await f.read("owner");
  expect(new Uint8Array(await refreshed.arrayBuffer())).toEqual(newer);
  f.links.mockResolvedValue([]);
  await expect(f.read("owner")).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(2);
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
  f.permission.mockResolvedValue({});
  await expect(f.read("member")).rejects.toThrow("Not Found");
  expect(f.stream).not.toHaveBeenCalled();
});

it.each(["private", "publication-private", "custom"])(
  "requires a live, method-specific grant for %s publication bytes even for the owner",
  async (variant) => {
    const f = fixture(true, "publication-protected");
    f.placementsForFiles.mockResolvedValue([{ id: "link", variant }]);
    f.ownership.mockResolvedValue([{ id: "owner-link" }]);
    f.roles.mockResolvedValue([{ roleId: "reader" }]);
    f.permission.mockResolvedValueOnce({});
    await expect(f.read("owner", "GET")).rejects.toThrow("Not Found");
    await f.read("reader", "GET", true);
    await f.read("reader", "GET");
    f.permission.mockResolvedValueOnce({});
    await expect(f.read("reader", "HEAD", true)).rejects.toThrow("Not Found");
    f.links.mockResolvedValue([]);
    await expect(f.read("reader", "GET", true)).rejects.toThrow("Not Found");
    expect(f.stream).toHaveBeenCalledTimes(2);
  },
);

it("honors a legacy attachment's exact grant and never substitutes its personal owner link", async () => {
  const f = fixture(true, "protected");
  f.placementsForFiles.mockResolvedValue([{ variant: "private" }]);
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  await f.read("reader", "GET", true);
  f.links.mockResolvedValue([]);
  await expect(f.read("owner", "GET")).rejects.toThrow("Not Found");
  await expect(f.read("reader", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(1);
});

it("restricts browser GETs of publication videos to playback after checking the live grant", async () => {
  const f = fixture(false, "publication-protected");
  f.articleOwners.mockResolvedValue([{ id: "publication-owner" }]);
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  const file = {
    id: "file",
    variant: "publication-protected",
    privateDigest: "digest",
    mimeType: "video/webm",
  };
  f.metadataByIds.mockResolvedValue([file]);
  const read = (destination: string, method = "GET") =>
    withConsistencyDatabase({} as never, () =>
      f.service.content({
        subjectId: "reader",
        fileId: file.id,
        current: true,
        request: new Request("http://localhost/content", {
          method,
          headers: { "Sec-Fetch-Dest": destination, Range: "bytes=10-20" },
        }),
      }),
    );
  for (const destination of ["document", "iframe", "empty"]) {
    await expect(read(destination)).rejects.toThrow("Not Found");
  }
  expect(f.stream).not.toHaveBeenCalled();
  await read("video");
  await read("empty", "HEAD");
  await f.read("reader", "GET", true);
  f.metadataByIds.mockResolvedValueOnce([
    { ...file, mimeType: "application/pdf" },
  ]);
  await read("empty");
  expect(f.stream).toHaveBeenCalledTimes(4);
  f.ownership.mockResolvedValue([{ subjectId: "owner" }]);
  await expect(read("empty")).rejects.toThrow("Not Found");
  f.ownership.mockResolvedValue([{ subjectId: "reader" }]);
  await read("empty");
  await expect(read("document")).rejects.toThrow("Not Found");
  f.links.mockResolvedValue([]);
  await expect(read("empty")).rejects.toThrow("Not Found");
  await expect(read("video")).rejects.toThrow("Not Found");
});

it("retains playback restrictions for a legacy video placed in a managed publication", async () => {
  const f = fixture(false, "protected");
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  f.metadataByIds.mockResolvedValue([
    {
      id: "file",
      variant: "protected",
      privateDigest: "digest",
      mimeType: "video/mp4",
    },
  ]);
  f.placementsForFiles.mockResolvedValue([
    { variant: "private", articleId: "article" },
  ]);
  f.articleOwners.mockResolvedValue([{ id: "publication-owner" }]);
  const read = () =>
    withConsistencyDatabase({} as never, () =>
      f.service.content({
        subjectId: "reader",
        fileId: "file",
        current: true,
        request: new Request("http://localhost/content", {
          headers: { "Sec-Fetch-Dest": "empty" },
        }),
      }),
    );
  await expect(read()).rejects.toThrow("Not Found");
  f.articleOwners.mockResolvedValue([]);
  await expect(read()).resolves.toBeInstanceOf(Response);
  expect(f.stream).toHaveBeenCalledTimes(1);
});

it("checks root membership afresh and refuses a missing or role-less private byte permission", async () => {
  const f = fixture(false, "publication-protected");
  const rootPermission = { id: "root", path: "*", method: "*" };
  const permission = {
    id: "permission",
    path: "/api/rbac/subjects/me/file-storage-module/files/file/content",
    method: "GET",
  };
  f.permission.mockResolvedValue({ rootPermission, permission });
  f.links.mockImplementation(({ params }) =>
    params.filters.and[0].value === "root"
      ? [{ roleId: "admin" }]
      : [{ roleId: "reader" }],
  );
  f.roles.mockResolvedValue([{ roleId: "admin" }]);
  await f.read("operator", "GET", true);
  f.roles.mockResolvedValueOnce([]);
  await expect(f.read("operator", "GET", true)).rejects.toThrow("Not Found");
  f.permission.mockResolvedValueOnce({ rootPermission });
  await expect(f.read("operator", "GET", true)).rejects.toThrow("Not Found");
  f.links.mockResolvedValueOnce([]);
  await expect(f.read("operator", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(1);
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
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  await f.read("member", "GET", true);
  await expect(f.read("member", "GET", true)).rejects.toThrow("Not Found");
  await expect(f.read("member", "GET")).rejects.toThrow("Not Found");
  expect(canRead).toHaveBeenCalledWith("member", "file");
  expect(f.permission).toHaveBeenCalled();
  expect(f.stream).toHaveBeenCalledTimes(1);
});

it("denies a visible placement without an exact stream grant", async () => {
  const f = fixture(false, "publication-protected");
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  f.permission.mockResolvedValueOnce({});
  await expect(f.read("reader", "GET", true)).rejects.toThrow("Not Found");
  expect(f.stream).not.toHaveBeenCalled();
});

it("refuses a copied protected URL when the publication no longer has a visible placement", async () => {
  const f = fixture(false, "publication-protected");
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  await f.read("reader", "GET", true);
  f.placementsForFiles.mockResolvedValue([]);
  await expect(f.read("reader", "GET", true)).rejects.toThrow("Not Found");
  await expect(f.read("reader", "HEAD", true)).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(1);
});

it("keeps a file's independent grant scoped to the requested method when its article is hidden", async () => {
  const f = fixture(false, "publication-protected");
  f.roles.mockResolvedValue([{ roleId: "reader" }]);
  f.placementsForFiles.mockResolvedValue([]);
  f.hasIndependentFileGrant.mockImplementation(
    async (_subject, _file, _path, method) => method === "GET",
  );
  await f.read("reader", "GET", true);
  await expect(f.read("reader", "HEAD", true)).rejects.toThrow("Not Found");
  expect(f.stream).toHaveBeenCalledTimes(1);
});
