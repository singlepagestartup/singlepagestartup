/**
 * BDD Suite: MCP content-management generic operations
 * Given content entities expose mocked server SDK adapters
 * When Codex calls generic find, create, update, delete, and localized update operations
 * Then the operations validate input, forward caller auth headers, and respect dry-run or confirmation guardrails
 */

import { z } from "zod";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  applyDeleteContentModelRecord,
  applyDestroyContentRecord,
  countContentModelRecords,
  countContentRelationRecords,
  findContentRelationRecords,
  getContentModelRecordById,
  getContentRelationRecordById,
  previewDeleteContentRelationRecord,
  previewDestroyContentRecord,
  restoreContentRecord,
  createContentModelRecord,
  createContentRelationRecord,
  describeContentEntities,
  describeContentModel,
  findContentModelRecords,
  previewDeleteContentModelRecord,
  updateContentModelRecord,
  updateContentRelationRecord,
  updateLocalizedContentField,
} from "./operations";
import { IContentEntityDescriptor } from "./types";

const authHeaders = {
  Authorization: "Bearer test-jwt",
};

function createApi(records: Record<string, unknown>[] = []) {
  return {
    find: jest.fn(async () => records),
    count: jest.fn(async () => records.length),
    findById: jest.fn(async ({ id }: { id: string }) =>
      records.find((record) => record.id === id),
    ),
    create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "created-record",
      ...data,
    })),
    createFromUrl: jest.fn(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "created-from-url-record",
        file: "https://storage.example.com/uploaded.webp",
        ...data,
      }),
    ),
    update: jest.fn(
      async ({ id, data }: { id: string; data: Record<string, unknown> }) => ({
        id,
        ...data,
      }),
    ),
    restore: jest.fn(async ({ id }: { id: string }) => ({
      id,
      deletedAt: null,
    })),
    destroy: jest.fn(async ({ id }: { id: string }) => ({
      id,
      destroyed: true as const,
    })),
    delete: jest.fn(async ({ id }: { id: string }) => ({
      id,
      deleted: true,
    })),
  };
}

function createDescriptor(
  api: ReturnType<typeof createApi>,
  props?: {
    key?: IContentEntityDescriptor["key"];
    kind?: IContentEntityDescriptor["kind"];
  },
): IContentEntityDescriptor {
  const key = props?.key ?? "blog.widget";

  return {
    key,
    kind: props?.kind ?? "model",
    module: key.split(".")[0],
    name: key.split(".").slice(1).join("."),
    route:
      key === "file-storage.file" ? "/api/file-storage/files" : `/api/${key}`,
    title: key,
    description: key,
    variants: ["default", "list"],
    fields: [
      { name: "id", type: "uuid", required: true },
      { name: "title", type: "json", localized: true },
      { name: "adminTitle", type: "text" },
    ],
    localizedFields: key === "blog.widget" ? ["title"] : [],
    relationFields: [],
    operations: ["find", "count", "get", "create", "update", "delete"],
    insertSchema: z
      .object({
        title: z.record(z.string(), z.any()).optional(),
        adminTitle: z.string().optional(),
        publishedAt: z.date().optional(),
        expiresAt: z.date().nullable().optional(),
      })
      .passthrough(),
    selectSchema: z.object({ id: z.string() }).passthrough(),
    api,
  };
}

describe("MCP content-management generic operations", () => {
  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  /**
   * BDD Scenario: Entity list exposes descriptor metadata
   * Given a supported blog widget descriptor
   * When Codex asks for content entities
   * Then the response includes fields, localized fields, variants, and operations
   */
  it("summarizes supported modules with nested model descriptors", () => {
    const api = createApi();
    const registry = [createDescriptor(api)];

    expect(describeContentEntities({ registry })).toEqual({
      modules: [
        expect.objectContaining({
          id: "blog",
          models: [
            expect.objectContaining({
              id: "widget",
              operations: [
                "find",
                "count",
                "get",
                "create",
                "update",
                "delete",
              ],
            }),
          ],
          relations: [],
        }),
      ],
    });
  });

  /**
   * BDD Scenario: Model schema exposes descriptor metadata
   * Given a supported blog widget descriptor
   * When Codex asks for the model schema
   * Then the response includes fields, localized fields, variants, and operations
   */
  it("describes model schema metadata", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];

    await expect(
      describeContentModel(
        {
          module: "blog",
          model: "widget",
        },
        { registry },
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        module: "blog",
        model: "widget",
        fields: expect.arrayContaining([
          expect.objectContaining({ name: "title", localized: true }),
        ]),
        localizedFields: ["title"],
        variants: ["default", "list"],
        operations: ["find", "count", "get", "create", "update", "delete"],
      }),
    );
  });

  /**
   * BDD Scenario: File model schema exposes upload examples
   * Given the file-storage file model supports uploads
   * When Codex asks for the model schema
   * Then the response shows URL and base64 upload examples for AI chat clients
   */
  it("describes file upload examples for file-storage files", async () => {
    const api = createApi();
    const registry = [createDescriptor(api, { key: "file-storage.file" })];

    await expect(
      describeContentModel(
        {
          module: "file-storage",
          model: "file",
        },
        { registry },
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        module: "file-storage",
        model: "file",
        writeExamples: expect.objectContaining({
          createFromUrl: expect.objectContaining({
            data: expect.objectContaining({
              url: "https://example.com/image.webp",
              alt: expect.any(Object),
            }),
          }),
          uploadBase64: expect.objectContaining({
            data: expect.objectContaining({
              contentBase64: "<base64-without-data-url-prefix>",
              fileName: "image.webp",
              mimeType: "image/webp",
              alt: expect.any(Object),
            }),
          }),
        }),
      }),
    );
  });

  it("returns full records by default and only the requested top-level fields for a summary", async () => {
    const article = {
      id: "entry",
      title: { ru: "Статья" },
      description: "Ж".repeat(65_536),
    };
    const registry = [createDescriptor(createApi([article]))];
    const selector = { module: "blog", model: "widget" };
    await expect(
      findContentModelRecords(selector, { registry, authHeaders }),
    ).resolves.toEqual([article]);
    await expect(
      findContentModelRecords(
        { ...selector, fields: ["id", "title", "unknown", "toString"] },
        { registry, authHeaders },
      ),
    ).resolves.toEqual([{ id: article.id, title: article.title }]);
  });

  /**
   * BDD Scenario: Filtered find forwards query arguments
   * Given a content entity SDK adapter supports filtered find
   * When Codex asks for blog widgets with filters and ordering
   * Then filters, order, limit, and caller auth headers are forwarded to the SDK
   */
  it("forwards filtered find arguments with caller auth headers", async () => {
    const api = createApi([{ id: "widget-1" }]);
    const registry = [createDescriptor(api)];

    await expect(
      findContentModelRecords(
        {
          module: "blog",
          model: "widget",
          filters: {
            and: [
              {
                column: "title->>en",
                method: "ilike",
                value: "Articles",
              },
            ],
          },
          orderBy: {
            and: [{ column: "createdAt", method: "desc" }],
          },
          limit: 2,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual([{ id: "widget-1" }]);

    expect(api.find).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            {
              column: "title->>en",
              method: "ilike",
              value: "Articles",
            },
          ],
        },
        orderBy: {
          and: [{ column: "createdAt", method: "desc" }],
        },
        limit: 2,
      },
      options: {
        headers: authHeaders,
      },
    });
  });

  /**
   * BDD Scenario: Create dry-run validates without writing
   * Given Codex prepares a create payload
   * When dryRun is true
   * Then validated data is returned and the SDK create method is not called
   */
  it("returns create previews without invoking SDK writes", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];

    await expect(
      createContentModelRecord(
        {
          module: "blog",
          model: "widget",
          data: {
            title: { en: "Articles" },
            adminTitle: "Articles",
          },
          dryRun: true,
        },
        { registry },
      ),
    ).resolves.toEqual({
      operation: "create",
      module: "blog",
      model: "widget",
      data: {
        title: { en: "Articles" },
        adminTitle: "Articles",
      },
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Create dry-run coerces date strings
   * Given Codex prepares a JSON create payload with an ISO-8601 date string
   * When dryRun is true
   * Then the validated preview contains a Date and the SDK create method is not called
   */
  it("coerces JSON date strings in create previews without invoking SDK writes", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];
    const publishedAt = "2022-07-06T21:00:00.000Z";

    const result = await createContentModelRecord(
      {
        module: "blog",
        model: "widget",
        data: {
          adminTitle: "Scheduled Articles",
          publishedAt,
        },
        dryRun: true,
      },
      { registry },
    );

    expect(result).toEqual({
      operation: "create",
      module: "blog",
      model: "widget",
      data: {
        adminTitle: "Scheduled Articles",
        publishedAt: new Date(publishedAt),
      },
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Relation create dry-run coerces date strings
   * Given Codex prepares a JSON relation create payload with a nullable optional date string
   * When dryRun is true
   * Then the relation preview validates the coerced Date without invoking SDK writes
   */
  it("coerces JSON date strings in relation create previews", async () => {
    const api = createApi();
    const registry = [
      createDescriptor(api, {
        key: "blog.categories-to-articles",
        kind: "relation",
      }),
    ];
    const expiresAt = "2023-01-02T03:04:05.000Z";

    await expect(
      createContentRelationRecord(
        {
          module: "blog",
          relation: "categories-to-articles",
          data: { expiresAt },
          dryRun: true,
        },
        { registry },
      ),
    ).resolves.toEqual({
      operation: "create",
      module: "blog",
      relation: "categories-to-articles",
      data: {
        expiresAt: new Date(expiresAt),
      },
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: File create from URL uses the file API route
   * Given an AI chat client provides a public image URL for file-storage.file
   * When dryRun is false
   * Then MCP calls the file SDK createFromUrl action instead of generic JSON create
   */
  it("creates file-storage file records from public URLs", async () => {
    const api = createApi();
    const registry = [createDescriptor(api, { key: "file-storage.file" })];

    await expect(
      createContentModelRecord(
        {
          module: "file-storage",
          model: "file",
          data: {
            url: "https://example.com/cover.webp",
            adminTitle: "Cover",
            alt: { en: "Cover alt", ru: "" },
          },
          dryRun: false,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      id: "created-from-url-record",
      file: "https://storage.example.com/uploaded.webp",
      url: "https://example.com/cover.webp",
      adminTitle: "Cover",
      alt: { en: "Cover alt", ru: "" },
    });

    expect(api.createFromUrl).toHaveBeenCalledWith({
      data: {
        url: "https://example.com/cover.webp",
        adminTitle: "Cover",
        alt: { en: "Cover alt", ru: "" },
      },
      options: {
        headers: authHeaders,
      },
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: File create from base64 uses multipart upload
   * Given an AI chat client has a generated image only inside its own sandbox
   * When it sends contentBase64 for file-storage.file
   * Then MCP uploads multipart data to the file-storage API with caller auth
   */
  it("creates file-storage file records from base64 content", async () => {
    const api = createApi();
    const registry = [createDescriptor(api, { key: "file-storage.file" })];
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: "file-record",
            file: "https://storage.example.com/cover.webp",
          },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(
      createContentModelRecord(
        {
          module: "file-storage",
          model: "file",
          data: {
            contentBase64: Buffer.from("image-content").toString("base64"),
            fileName: "cover.webp",
            mimeType: "image/webp",
            adminTitle: "Cover",
            alt: { en: "Cover alt", ru: "" },
          },
          dryRun: false,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      id: "file-record",
      file: "https://storage.example.com/cover.webp",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_SERVICE_URL}/api/file-storage/files`,
      expect.objectContaining({
        method: "POST",
        headers: authHeaders,
        body: expect.any(FormData),
      }),
    );

    const body = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(body.get("data")).toBe(
      JSON.stringify({
        mimeType: "image/webp",
        adminTitle: "Cover",
        alt: { en: "Cover alt", ru: "" },
      }),
    );
    expect(body.get("file")).toBeInstanceOf(File);
    expect(api.create).not.toHaveBeenCalled();
    expect(api.createFromUrl).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: File create rejects inaccessible client paths
   * Given ChatGPT created an image inside /mnt/data
   * When it passes that local path to file-storage.file
   * Then MCP returns an actionable validation error instead of creating a broken record
   */
  it("rejects MCP client local paths for file-storage files", async () => {
    const api = createApi();
    const registry = [createDescriptor(api, { key: "file-storage.file" })];

    await expect(
      createContentModelRecord(
        {
          module: "file-storage",
          model: "file",
          data: {
            file: "/mnt/data/cover.webp",
            adminTitle: "Cover",
          },
          dryRun: false,
        },
        { registry, authHeaders },
      ),
    ).rejects.toThrow("file-storage.file cannot read MCP client local paths");

    expect(api.create).not.toHaveBeenCalled();
    expect(api.createFromUrl).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Update forwards validated patch
   * Given a content entity SDK adapter supports update
   * When Codex applies a generic update
   * Then the validated patch and caller auth headers are forwarded to the SDK
   */
  it("forwards generic update patches with caller auth headers", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];

    await expect(
      updateContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          data: {
            adminTitle: "Fresh Articles",
          },
          dryRun: false,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      id: "widget-1",
      adminTitle: "Fresh Articles",
    });

    expect(api.update).toHaveBeenCalledWith({
      id: "widget-1",
      data: {
        adminTitle: "Fresh Articles",
      },
      options: {
        headers: authHeaders,
      },
    });
  });

  /**
   * BDD Scenario: Update forwards coerced date patch
   * Given Codex prepares a JSON update payload with an ISO-8601 date string
   * When Codex applies a generic update
   * Then the SDK receives a Date value with caller auth headers
   */
  it("coerces JSON date strings before forwarding update patches", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];
    const publishedAt = "2022-07-06T21:00:00.000Z";

    await expect(
      updateContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          data: { publishedAt },
          dryRun: false,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      id: "widget-1",
      publishedAt: new Date(publishedAt),
    });

    expect(api.update).toHaveBeenCalledWith({
      id: "widget-1",
      data: {
        publishedAt: new Date(publishedAt),
      },
      options: {
        headers: authHeaders,
      },
    });
  });

  /**
   * BDD Scenario: Relation update forwards coerced date patch
   * Given Codex prepares a JSON relation update payload with an ISO-8601 date string
   * When Codex applies a generic relation update
   * Then the SDK receives a Date value with caller auth headers
   */
  it("coerces JSON date strings before forwarding relation update patches", async () => {
    const api = createApi();
    const registry = [
      createDescriptor(api, {
        key: "blog.categories-to-articles",
        kind: "relation",
      }),
    ];
    const publishedAt = "2024-02-03T04:05:06.000Z";

    await updateContentRelationRecord(
      {
        module: "blog",
        relation: "categories-to-articles",
        id: "relation-1",
        data: { publishedAt },
        dryRun: false,
      },
      { registry, authHeaders },
    );

    expect(api.update).toHaveBeenCalledWith({
      id: "relation-1",
      data: {
        publishedAt: new Date(publishedAt),
      },
      options: {
        headers: authHeaders,
      },
    });
  });

  /**
   * BDD Scenario: Invalid date payload rejects before writes
   * Given Codex prepares invalid JSON values for a date field
   * When Codex applies create and update mutations
   * Then validation fails before the SDK write methods are invoked
   */
  it.each(["not-a-date", 1657141200000, { iso: "2022-07-06T21:00:00.000Z" }])(
    "rejects invalid JSON date value %p before SDK writes",
    async (publishedAt) => {
      const api = createApi();
      const registry = [createDescriptor(api)];

      await expect(
        createContentModelRecord(
          {
            module: "blog",
            model: "widget",
            data: { publishedAt },
            dryRun: false,
          },
          { registry },
        ),
      ).rejects.toThrow(
        'Validation error. Field "publishedAt" must be a valid ISO-8601 date string.',
      );

      await expect(
        updateContentModelRecord(
          {
            module: "blog",
            model: "widget",
            id: "widget-1",
            data: { publishedAt },
            dryRun: false,
          },
          { registry },
        ),
      ).rejects.toThrow(
        'Validation error. Field "publishedAt" must be a valid ISO-8601 date string.',
      );

      expect(api.create).not.toHaveBeenCalled();
      expect(api.update).not.toHaveBeenCalled();
    },
  );

  /**
   * BDD Scenario: Delete requires preview token before apply
   * Given delete-preview returns the current record and token
   * When delete-apply uses that exact token with confirm true
   * Then the SDK delete method is invoked for the selected record
   */
  it("guards delete apply with an exact preview token", async () => {
    const api = createApi([{ id: "widget-1", adminTitle: "Articles" }]);
    const registry = [createDescriptor(api)];

    const preview = await previewDeleteContentModelRecord(
      { module: "blog", model: "widget", id: "widget-1" },
      { registry, authHeaders },
    );
    expect(preview).toEqual({
      module: "blog",
      model: "widget",
      id: "widget-1",
      record: {
        id: "widget-1",
        adminTitle: "Articles",
      },
      confirmationToken: expect.any(String),
    });

    await expect(
      applyDeleteContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          confirm: true,
          confirmationToken: "wrong-token",
        },
        { registry, authHeaders },
      ),
    ).rejects.toThrow(
      "Validation error. Delete confirmation token does not match the caller or current record",
    );

    await expect(
      applyDeleteContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          confirm: true,
          confirmationToken: preview.confirmationToken,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      id: "widget-1",
      deleted: true,
    });
    expect(api.delete).toHaveBeenCalledWith({
      id: "widget-1",
      options: {
        headers: authHeaders,
      },
    });
  });

  /**
   * BDD Scenario: API RBAC refuses a delete
   * Given the API refuses deleting for the current subject
   * When delete-apply runs with the exact preview token
   * Then the same permission error reaches the MCP caller
   */
  it("preserves the API permission error when the subject cannot delete", async () => {
    const api = createApi([{ id: "widget-1", adminTitle: "Articles" }]);
    api.delete.mockRejectedValue(
      new Error("Permission error. Deleting is forbidden"),
    );
    const registry = [createDescriptor(api)];

    const preview = await previewDeleteContentModelRecord(
      { module: "blog", model: "widget", id: "widget-1" },
      { registry, authHeaders },
    );
    await expect(
      applyDeleteContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          confirm: true,
          confirmationToken: preview.confirmationToken,
        },
        { registry, authHeaders },
      ),
    ).rejects.toThrow("Permission error. Deleting is forbidden");
    expect(api.delete).toHaveBeenCalledWith({
      id: "widget-1",
      options: { headers: authHeaders },
    });
  });

  /**
   * BDD Scenario: API RBAC permits a delete
   * Given the API permits deleting for the current subject
   * When delete-apply runs with the exact preview token
   * Then the SDK delete runs for the selected record
   */
  it("applies delete with the current subject credentials", async () => {
    const api = createApi([{ id: "widget-1", adminTitle: "Articles" }]);
    const registry = [createDescriptor(api)];

    const preview = await previewDeleteContentModelRecord(
      { module: "blog", model: "widget", id: "widget-1" },
      { registry, authHeaders },
    );
    await expect(
      applyDeleteContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          confirm: true,
          confirmationToken: preview.confirmationToken,
        },
        {
          registry,
          authHeaders,
        },
      ),
    ).resolves.toEqual({ id: "widget-1", deleted: true });
    expect(api.delete).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario: RBAC permissions apply to all content operations
   * Given an authenticated connection
   * When it finds, updates and previews a delete
   * Then each operation reaches the SDK as before
   */
  it("forwards subject credentials for reads, writes and delete previews", async () => {
    const api = createApi([{ id: "widget-1", adminTitle: "Articles" }]);
    const registry = [createDescriptor(api)];
    const options = { registry, authHeaders };

    await expect(
      findContentModelRecords({ module: "blog", model: "widget" }, options),
    ).resolves.toHaveLength(1);
    await expect(
      updateContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
          dryRun: false,
          data: { adminTitle: "Renamed" },
        },
        options,
      ),
    ).resolves.toEqual({ id: "widget-1", adminTitle: "Renamed" });
    await expect(
      previewDeleteContentModelRecord(
        { module: "blog", model: "widget", id: "widget-1" },
        options,
      ),
    ).resolves.toMatchObject({
      confirmationToken: expect.any(String),
    });
  });

  /**
   * BDD Scenario: Explicit deleted mode and versioned permanent removal
   * Given an authenticated editor with a deleted model or relation record
   * When the editor queries, restores or confirms permanent removal
   * Then the SDK receives the exact marker and caller and rejects mismatched previews
   */
  it.each(["model", "relation"] as const)(
    "checks the deleted %s and caller before permanent removal",
    async (kind) => {
      const isModel = kind === "model";
      const name = isModel ? "article" : "categories-to-articles";
      const selector = isModel
        ? { module: "blog", model: name }
        : { module: "blog", relation: name };
      const id = "row-1";
      const record: Record<string, unknown> = { id };
      const api = createApi([record]);
      const descriptor = createDescriptor(api, { key: "blog." + name, kind });
      descriptor.operations = [...descriptor.operations, "restore", "destroy"];
      const options = { registry: [descriptor], authHeaders };
      const sdkOptions = { headers: authHeaders };
      const target = { ...selector, id };
      const soft = await (
        isModel
          ? previewDeleteContentModelRecord
          : previewDeleteContentRelationRecord
      )(target, options);
      const deletedAt = "2026-03-01T04:05:06.789Z";
      record.deletedAt = isModel ? new Date(deletedAt) : deletedAt;
      const params = { deleted: "only" };
      await (isModel ? findContentModelRecords : findContentRelationRecords)(
        { ...selector, ...params },
        options,
      );
      await (isModel ? countContentModelRecords : countContentRelationRecords)(
        { ...selector, ...params },
        options,
      );
      await (
        isModel ? getContentModelRecordById : getContentRelationRecordById
      )({ ...target, ...params }, options);
      expect(api.find).toHaveBeenCalledWith({
        params: { ...params, limit: 25 },
        options: sdkOptions,
      });
      expect(api.count).toHaveBeenCalledWith({ params, options: sdkOptions });
      expect(api.findById).toHaveBeenLastCalledWith({
        id,
        params,
        options: sdkOptions,
      });
      const preview = await previewDestroyContentRecord(target, options);
      expect(preview.deletedAt).toBe(deletedAt);
      const apply = {
        ...target,
        deletedAt,
        confirm: true,
        confirmationToken: preview.confirmationToken,
      };
      await expect(
        applyDestroyContentRecord(
          { ...apply, confirmationToken: soft.confirmationToken },
          options,
        ),
      ).rejects.toThrow("Destroy confirmation");
      await expect(
        applyDestroyContentRecord(apply, {
          ...options,
          authHeaders: { Authorization: "Bearer another-user" },
        }),
      ).rejects.toThrow("Destroy confirmation");
      await expect(
        applyDestroyContentRecord({ ...apply, confirm: false }, options),
      ).rejects.toThrow();
      await expect(
        applyDestroyContentRecord(
          { ...apply, deletedAt: "2026-03-01T04:05:06.788Z" },
          options,
        ),
      ).rejects.toThrow("Destroy confirmation");
      record.updatedAt = "2026-03-01T06:00:00.000Z";
      await expect(applyDestroyContentRecord(apply, options)).rejects.toThrow(
        "Destroy confirmation",
      );
      expect(api.destroy).not.toHaveBeenCalled();
      await restoreContentRecord({ ...target, deletedAt }, options);
      expect(api.restore).toHaveBeenCalledWith({
        id,
        deletedAt,
        options: sdkOptions,
      });
      const renewed = await previewDestroyContentRecord(target, options);
      await expect(
        applyDestroyContentRecord(
          { ...apply, confirmationToken: renewed.confirmationToken },
          options,
        ),
      ).resolves.toEqual({ id, destroyed: true });
      expect(api.destroy).toHaveBeenCalledWith({
        id,
        deletedAt,
        confirm: true,
        options: sdkOptions,
      });
    },
  );

  /**
   * BDD Scenario: No lifecycle changes through ordinary writes
   * Given an entity whose insert schema allows extensions
   * When a caller supplies deletedAt during create or update
   * Then the SDK receives neither write
   */
  it("rejects deletedAt in ordinary writes despite a loose insert schema", async () => {
    const api = createApi();
    const registry = [createDescriptor(api)];
    const input = {
      module: "blog",
      model: "widget",
      data: { deletedAt: null },
      dryRun: false,
    };
    await expect(createContentModelRecord(input, { registry })).rejects.toThrow(
      "Use delete or restore",
    );
    await expect(
      updateContentModelRecord({ ...input, id: "row-1" }, { registry }),
    ).rejects.toThrow("Use delete or restore");
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: Delete preview includes known relation context
   * Given a blog widget is linked through host external widget relations
   * When Codex previews deleting the blog widget
   * Then the preview includes related host relation records discovered through SDK reads
   */
  it("includes host relation context in blog widget delete previews", async () => {
    const blogApi = createApi([{ id: "widget-1", adminTitle: "Articles" }]);
    const externalRelationApi = createApi([
      {
        id: "external-relation-1",
        widgetId: "host-widget-1",
        externalModule: "blog",
        externalWidgetId: "widget-1",
      },
    ]);
    const hostWidgetApi = createApi([
      {
        id: "host-widget-1",
        adminTitle: "Articles slot",
      },
    ]);
    const pageWidgetApi = createApi([
      {
        id: "page-widget-1",
        pageId: "page-1",
        widgetId: "host-widget-1",
      },
    ]);
    const registry = [
      createDescriptor(blogApi),
      createDescriptor(externalRelationApi, {
        key: "host.widgets-to-external-widgets",
        kind: "relation",
      }),
      createDescriptor(hostWidgetApi, { key: "host.widget" }),
      createDescriptor(pageWidgetApi, {
        key: "host.pages-to-widgets",
        kind: "relation",
      }),
    ];

    await expect(
      previewDeleteContentModelRecord(
        {
          module: "blog",
          model: "widget",
          id: "widget-1",
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        module: "blog",
        model: "widget",
        id: "widget-1",
        relationContext: {
          externalWidgetRelations: [
            {
              id: "external-relation-1",
              widgetId: "host-widget-1",
              externalModule: "blog",
              externalWidgetId: "widget-1",
            },
          ],
          hostWidgets: [
            {
              id: "host-widget-1",
              adminTitle: "Articles slot",
            },
          ],
          pageWidgets: [
            {
              id: "page-widget-1",
              pageId: "page-1",
              widgetId: "host-widget-1",
            },
          ],
        },
      }),
    );
  });

  /**
   * BDD Scenario: Localized update dry-run preserves siblings
   * Given a blog widget title has English and Russian values
   * When Codex dry-runs title.en update
   * Then the proposed patch changes English and keeps Russian without invoking update
   */
  it("dry-runs localized field updates without dropping sibling locales", async () => {
    const api = createApi([
      {
        id: "widget-1",
        title: {
          en: "Articles",
          ru: "Статьи",
        },
      },
    ]);
    const registry = [createDescriptor(api)];

    await expect(
      updateLocalizedContentField(
        {
          entity: "blog.widget",
          id: "widget-1",
          field: "title",
          locale: "en",
          value: "Fresh articles",
          dryRun: true,
        },
        { registry, authHeaders },
      ),
    ).resolves.toEqual({
      operation: "localized-field-update",
      module: "blog",
      model: "widget",
      id: "widget-1",
      before: {
        en: "Articles",
        ru: "Статьи",
      },
      after: {
        en: "Fresh articles",
        ru: "Статьи",
      },
      data: {
        title: {
          en: "Fresh articles",
          ru: "Статьи",
        },
      },
    });
    expect(api.update).not.toHaveBeenCalled();
  });
});

it("preserves the metadata concurrency token through a strict model schema", async () => {
  const api = createApi();
  const descriptor = createDescriptor(api, { key: "blog.article" });
  descriptor.insertSchema = z.object({
    metadata: z.record(z.string(), z.unknown()),
  });
  const previous = { campaign: { name: "keep" } };
  const next = { ...previous, seo: { title: { en: "New title" } } };
  await updateContentModelRecord(
    {
      module: "blog",
      model: "article",
      id: "record-1",
      dryRun: false,
      data: { metadata: next, _expectedMetadata: previous },
    },
    { registry: [descriptor], authHeaders },
  );
  expect(api.update).toHaveBeenCalledWith({
    id: "record-1",
    data: { metadata: next, _expectedMetadata: previous },
    options: { headers: authHeaders },
  });
});
