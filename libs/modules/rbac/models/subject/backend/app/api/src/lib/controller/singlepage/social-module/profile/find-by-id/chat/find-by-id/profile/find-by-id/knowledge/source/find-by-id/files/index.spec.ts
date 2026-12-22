const mockSourceFiles = jest.fn();
const mockSetFiles = jest.fn();
const mockRebuild = jest.fn();
const mockCreateFile = jest.fn();
const mockDeleteFile = jest.fn();
const mockSource = {
  id: "source",
  contentHash: "hash",
  indexedContentHash: "hash" as string | null,
};
const mockScope = {
  sourceFiles: mockSourceFiles,
  setFiles: mockSetFiles,
  findSourceById: jest.fn(async () => mockSource),
};
jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => ({
  Service: jest.fn(() => ({
    rebuildFiles: mockRebuild,
    source: {
      ...mockScope,
      withTransaction: (operation: (scope: typeof mockScope) => unknown) =>
        operation(mockScope),
    },
  })),
}));
jest.mock("@sps/file-storage/models/file/sdk/server", () => ({
  api: { create: mockCreateFile, delete: mockDeleteFile },
}));
/**
 * BDD Suite: Scoped Knowledge attachments.
 * Given: a Source and uploaded or attached files.
 * When: files are uploaded, removed or reanalyzed.
 * Then: validated bytes and metadata are preserved and failures retain scope.
 */
import { Handler } from "./index";
const subject = {
  modules: { knowledge: { source: mockScope } },
  providerConnections: {
    resolve: jest
      .fn()
      .mockRejectedValue(
        new Error(
          "Permission error. Configure an active provider API key for this agent",
        ),
      ),
  },
};
function context(
  body: FormData,
  employee?: { storeId: string; subjectId: string },
) {
  return {
    req: {
      method: "POST",
      param: (name: string) =>
        ({
          id: "subject",
          socialModuleProfileId: "requester",
          socialModuleChatId: "chat",
          targetSocialModuleProfileId: "assistant",
          knowledgeModuleSourceId: "source",
        })[name],
      formData: async () => body,
    },
    get: () => employee,
    json: (value: any) => value,
  } as any;
}
beforeEach(() => {
  jest.clearAllMocks();
  mockSource.indexedContentHash = "hash";
  mockSourceFiles.mockResolvedValue([
    { relation: { id: "first-link" }, file: { id: "first" } },
    { relation: { id: "second-link" }, file: { id: "second" } },
  ]);
  mockSetFiles.mockResolvedValue(undefined);
  mockRebuild.mockResolvedValue(mockSource);
});
it("rejects SVG uploads before persisting file or Source changes", async () => {
  const currentFiles: { file: { id: string } }[] =
    await mockSourceFiles("source");
  let attachedIds = currentFiles.map(({ file }) => file.id);
  const savedUploads: File[] = [];
  const body = new FormData();
  body.set(
    "files",
    new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }),
  );
  await mockCreateFile.withImplementation(
    async ({ data }) => {
      savedUploads.push(data.file);
      return { id: "uploaded" };
    },
    () =>
      mockSetFiles.withImplementation(
        async (_sourceId, ids: string[]) => {
          attachedIds = [...ids];
        },
        async () => {
          await expect(
            new Handler(subject as never).execute(context(body)),
          ).rejects.toMatchObject({
            status: 400,
            message: expect.stringContaining("logo.svg"),
          });
        },
      ),
  );
  expect(savedUploads).toEqual([]);
  expect(attachedIds).toEqual(["first", "second"]);
});
it("preserves uploaded text bytes, filename and MIME type across FormData runtimes", async () => {
  const savedUploads: File[] = [];
  const body = new FormData();
  body.set(
    "files",
    new File(["Original UTF-8 notes: привет"], "notes.txt", {
      type: "text/plain",
    }),
  );
  mockCreateFile.mockImplementationOnce(async ({ data }) => {
    savedUploads.push(data.file);
    return { id: "uploaded" };
  });
  mockSetFiles.mockImplementationOnce(async (_sourceId, ids: string[]) => {
    mockSourceFiles.mockResolvedValue(ids.map((id) => ({ file: { id } })));
  });
  const result = await new Handler(subject as never).execute(context(body));
  expect(savedUploads).toHaveLength(1);
  const [uploaded] = savedUploads;
  expect(uploaded.name).toBe("notes.txt");
  expect(uploaded.type).toBe("text/plain");
  expect(Buffer.from(await uploaded.arrayBuffer())).toEqual(
    Buffer.from("Original UTF-8 notes: привет", "utf8"),
  );
  expect(result).toMatchObject({
    data: {
      files: [
        { file: { id: "first" } },
        { file: { id: "second" } },
        { file: { id: "uploaded" } },
      ],
    },
  });
});
it("returns the rebuilt Source when removing an attachment", async () => {
  const body = new FormData();
  body.set("removeFileId", "first");
  body.set("expectedContentHash", "hash");
  mockSource.indexedContentHash = null;
  const currentFiles: { relation: { id: string }; file: { id: string } }[] =
    await mockSourceFiles("source");
  const rebuiltSource = {
    ...mockSource,
    contentHash: "rebuilt-hash",
    indexedContentHash: "rebuilt-hash",
  };
  mockSetFiles.mockImplementationOnce(async (_sourceId, ids: string[]) => {
    mockSourceFiles.mockResolvedValue(
      ids.map(
        (id) => currentFiles.find(({ file }) => file.id === id) ?? { file: { id } },
      ),
    );
  });
  mockRebuild.mockResolvedValueOnce(rebuiltSource);
  const savedUploads: File[] = [];
  await mockCreateFile.withImplementation(
    async ({ data }) => {
      savedUploads.push(data.file);
      return { id: "uploaded" };
    },
    async () => {
      const result = await new Handler(subject as never).execute(context(body));
      expect(result).toEqual({
        data: {
          source: rebuiltSource,
          files: [{ relation: { id: "second-link" }, file: { id: "second" } }],
        },
      });
    },
  );
  expect(savedUploads).toEqual([]);
});
it("rejects failed explicit reanalysis", async () => {
  const body = new FormData();
  body.set("reanalyze", "true");
  mockRebuild.mockRejectedValueOnce(new Error("Rebuild unavailable"));
  await expect(
    new Handler(subject as never).execute(context(body)),
  ).rejects.toThrow("Rebuild unavailable");
});
it("discards only new uploads if indexing fails", async () => {
  const currentFiles: { file: { id: string } }[] =
    await mockSourceFiles("source");
  const originalFiles = new Map<string, Buffer>(
    currentFiles.map(({ file }) => [file.id, Buffer.from(`${file.id} notes`)]),
  );
  const storedFiles = new Map(originalFiles);
  let savedUpload: Buffer | undefined;
  const body = new FormData();
  body.set(
    "files",
    new File(["New notes"], "notes.txt", { type: "text/plain" }),
  );
  mockCreateFile.mockImplementationOnce(async ({ data }) => {
    savedUpload = Buffer.from(await data.file.arrayBuffer());
    storedFiles.set("new-upload", savedUpload);
    return { id: "new-upload" };
  });
  mockRebuild.mockRejectedValueOnce(
    Object.assign(new Error("Index unavailable"), { status: 503 }),
  );
  await mockDeleteFile.withImplementation(
    async ({ id }) => {
      storedFiles.delete(id);
    },
    async () => {
      await expect(
        new Handler(subject as never).execute(context(body)),
      ).rejects.toMatchObject({ status: 503 });
    },
  );
  expect(savedUpload).toEqual(Buffer.from("New notes"));
  expect(storedFiles).toEqual(originalFiles);
});
it("rejects unattached files and prevents analysis after a stale Source conflict", async () => {
  const currentFiles: { relation: { id: string }; file: { id: string } }[] =
    await mockSourceFiles("source");
  const handler = new Handler(subject as never);
  const readContext = context(new FormData());
  readContext.req.method = "GET";
  readContext.req.query = () => undefined;
  mockSource.indexedContentHash = null;
  mockSetFiles.mockImplementation(
    async (_sourceId, ids: string[], _previousIds, expectedContentHash) => {
      if (expectedContentHash === "stale") {
        throw new Error("Conflict error. Source changed");
      }
      mockSourceFiles.mockResolvedValue(
        currentFiles.filter(({ file }) => ids.includes(file.id)),
      );
    },
  );
  mockRebuild.mockImplementation(async () => {
    mockSource.indexedContentHash = mockSource.contentHash;
    return mockSource;
  });
  const body = new FormData();
  body.set("removeFileId", "foreign");
  await expect(handler.execute(context(body))).rejects.toMatchObject({
    status: 400,
    message: expect.stringContaining("not attached"),
  });
  expect(await handler.execute(readContext)).toEqual({ data: currentFiles });
  expect(mockSource.indexedContentHash).toBeNull();
  body.set("removeFileId", "first");
  body.set("expectedContentHash", "stale");
  await expect(handler.execute(context(body))).rejects.toMatchObject({
    status: 409,
  });
  expect(await handler.execute(readContext)).toEqual({ data: currentFiles });
  expect(mockSource.indexedContentHash).toBeNull();
});

it("rejects employee file changes before upload or reindex when the employee has no active key", async () => {
  const handler = new Handler(subject as never);
  const readContext = context(new FormData());
  readContext.req.method = "GET";
  readContext.req.query = () => undefined;
  const currentFiles: { relation: { id: string }; file: { id: string } }[] =
    await mockSourceFiles("source");
  const uploadedBytes: Buffer[] = [];
  mockSource.indexedContentHash = null;
  const body = new FormData();
  body.set("files", new File(["source"], "source.txt", { type: "text/plain" }));
  const employee = { storeId: "store", subjectId: "employee" };
  const missingKey = subject.providerConnections.resolve.getMockImplementation()!;
  const env = jest.replaceProperty(process, "env", {
    ...process.env,
    KNOWLEDGE_EMBEDDING_PROVIDER: "openai",
  });
  try {
    subject.providerConnections.resolve.mockImplementation(
      async (storeId, subjectId, capability) => {
        if (
          storeId === employee.storeId &&
          subjectId === employee.subjectId &&
          capability === "embedding"
        ) {
          return missingKey();
        }
        throw new Error("No credential fixture for this scope");
      },
    );
    mockCreateFile.mockImplementation(async ({ data }) => {
      uploadedBytes.push(Buffer.from(await data.file.arrayBuffer()));
      return { id: "uploaded" };
    });
    mockSetFiles.mockImplementation(async (_sourceId, ids: string[]) => {
      mockSourceFiles.mockResolvedValue(
        ids.map(
          (id) => currentFiles.find(({ file }) => file.id === id) ?? { file: { id } },
        ),
      );
    });
    mockRebuild.mockImplementation(async () => {
      mockSource.indexedContentHash = mockSource.contentHash;
      return mockSource;
    });
    await expect(
      handler.execute(context(body, employee)),
    ).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining("Configure an active provider API key"),
    });
    expect(uploadedBytes).toEqual([]);
    expect(await handler.execute(readContext)).toEqual({ data: currentFiles });
    expect(mockSource.indexedContentHash).toBeNull();
  } finally {
    subject.providerConnections.resolve.mockImplementation(missingKey);
    mockCreateFile.mockReset();
    mockSetFiles.mockReset();
    mockRebuild.mockReset();
    env.restore();
  }
});
