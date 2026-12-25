/**
 * BDD Suite: Knowledge Source transaction consistency.
 * Given: saved Sources, attachment links and indexed chunks in PostgreSQL.
 * When: content, attachments or derived records change.
 * Then: concurrent validation and partial failures preserve a consistent Source.
 */
jest.mock("@sps/providers-kv", () => {
  const values = new Map<string, string>();
  return {
    Provider: class {
      async get({ prefix, key }: any) {
        return values.get(prefix + key);
      }
      async set({ prefix, key, value }: any) {
        values.set(prefix + key, value);
      }
    },
  };
});
import { ConsistencyStore } from "@sps/providers-db";
import {
  configureRecordAccess,
  createAppAssembly,
  resourceIdentity,
  scopeDependencyKey,
} from "@sps/shared-backend-api";
const consistency = new ConsistencyStore();
import {
  createKnowledgeServices as assembleKnowledgeServices,
  type IKnowledgeCompositionProps,
} from "./index";
import { OpenAiEmbeddingClient } from "../embedding";
import type { TWorkRequestAuthorization } from "@sps/shared-third-parties";
import { KnowledgeIndexer } from "../indexer";
import { Service as KnowledgeService } from "../service";
import { Service as StartupSourceService } from "@sps/knowledge/models/source/backend/app/api/src/lib/service/startup";
import { Service as FileStorageFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as SourceTable } from "@sps/knowledge/models/source/backend/repository/database";
import { Table as ChunkTable } from "@sps/knowledge/models/chunk/backend/repository/database";
import { Table as FileTable } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as SourceFileTable } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/repository/database";
import { Table as SourceChunkTable } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import { eq, inArray } from "drizzle-orm";
import { assembleContent, hashContent } from "../service/utils";
import { randomUUID } from "node:crypto";
import { PublicUpload } from "@sps/file-storage/models/file/backend/app/api/src/lib/service/startup/public-upload";

const assembly = createAppAssembly();
configureRecordAccess(
  {
    create: jest.fn(),
    remove: jest.fn(),
    visibility: async () => () => undefined,
  },
  assembly,
);
function createKnowledgeServices(props?: IKnowledgeCompositionProps) {
  return assembleKnowledgeServices({ ...props, assembly });
}

const repository = createKnowledgeServices({
  processing: false,
}).source;
jest
  .spyOn(FileStorageFileService.prototype, "readBytes")
  .mockResolvedValue(Buffer.from("Fixture text"));
const db = getDrizzle({ SourceTable, ChunkTable, FileTable, SourceFileTable });
const sourceIds: string[] = [];
const fileIds: string[] = [];
const vector = Array(768).fill(0);
vector[0] = 1;
async function source(content: string) {
  const item = await repository.upsertSourceBySlug({
    slug: `knowledge-test-${randomUUID()}`,
    title: "Test Source",
    content,
  });
  sourceIds.push(item!.id);
  return item!;
}
function chunk(text: string) {
  return {
    text,
    embedding: vector,
    chunkIndex: 0,
    tokenEstimate: 5,
    contentHash: hashContent(text),
    metadata: {},
  };
}

afterAll(async () => {
  for (const id of new Set(sourceIds)) {
    const linked = db
      .select({ id: SourceChunkTable.chunkId })
      .from(SourceChunkTable)
      .where(eq(SourceChunkTable.sourceId, id));
    await db.delete(ChunkTable).where(inArray(ChunkTable.id, linked));
    await db.delete(SourceTable).where(eq(SourceTable.id, id));
  }
  for (const id of fileIds)
    await db.delete(FileTable).where(eq(FileTable.id, id));
  await getPostgresClient().end();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest
    .spyOn(FileStorageFileService.prototype, "readBytes")
    .mockResolvedValue(Buffer.from("Fixture text"));
});

it("publishes learned text with its index or rolls back and leaves the previous version searchable", async () => {
  const embeddingClient = {
    embed: jest.fn(async () => vector),
    embedMany: jest.fn(async (parts: string[]) => parts.map(() => vector)),
    validateEmbedding: jest.fn(),
  };
  const knowledge = new KnowledgeService({
    source: repository,
    embeddingClient,
  });
  const data = {
    slug: "atomic-" + randomUUID(),
    title: "Original title",
    content: "Original searchable text",
  };
  embeddingClient.embedMany.mockRejectedValueOnce(
    new Error("embedding provider offline"),
  );
  await expect(knowledge.learnContent(data)).rejects.toMatchObject({
    status: 503,
  });
  expect(
    await db
      .select({ id: SourceTable.id })
      .from(SourceTable)
      .where(eq(SourceTable.slug, data.slug)),
  ).toEqual([]);

  const { source: created } = await knowledge.learnContent(data);
  sourceIds.push(created.id);
  expect(created.indexedContentHash).toEqual(created.contentHash);
  const search = () =>
    knowledge.searchAuthorizedSources({
      query: "design",
      sourceIds: [created.id],
    });
  const original = await search();
  expect(original[0]?.text).toBe(data.content);
  embeddingClient.embedMany.mockRejectedValueOnce(
    new Error("embedding provider offline"),
  );
  await expect(
    knowledge.updateSource({
      sourceId: created.id,
      title: "Changed title",
      content: "Changed content",
      expectedContentHash: created.contentHash,
    }),
  ).rejects.toMatchObject({ status: 503 });
  expect(await repository.findSourceById(created.id)).toMatchObject({
    title: data.title,
    content: data.content,
    contentHash: created.contentHash,
    indexedContentHash: created.indexedContentHash,
  });
  expect(await search()).toEqual(original);
});

function embeddingFetch() {
  return Object.assign(jest.fn(), { preconnect: jest.fn() });
}

function embeddingService(
  apiKey: TWorkRequestAuthorization,
  fetcher: typeof fetch,
) {
  return new KnowledgeService({
    source: createKnowledgeServices({ processing: false }).source,
    embeddingClient: new OpenAiEmbeddingClient({
      baseUrl: "https://embeddings.test/v1",
      model: "text-embedding-3-large",
      apiKey,
      fetcher,
    }),
  });
}

it.each([401, 429, "missing key", "authorization revoked"] as const)(
  "indexes the same Source after correcting an embedding rejection (%s)",
  async (failure) => {
    const current = await source("Retry rejected embedding");
    const fetcher = embeddingFetch();
    if (typeof failure === "number") {
      fetcher.mockResolvedValueOnce(
        new Response("private response", { status: failure }),
      );
    }
    let key: TWorkRequestAuthorization = "first-key";
    if (failure === "missing key") {
      key = "";
    } else if (failure === "authorization revoked") {
      key = async () => {
        throw new Error("private connection details");
      };
    }
    const index = (service: KnowledgeService) =>
      failure === "missing key"
        ? service.indexAuthorizedSource({ sourceId: current.id })
        : service.reindexSource(current.id);
    await expect(index(embeddingService(key, fetcher))).rejects.toMatchObject({
      status: 503,
      message:
        typeof failure === "number"
          ? `Knowledge embedding request was rejected (HTTP ${failure}).`
          : "Knowledge embedding request could not be authorized.",
    });
    expect(fetcher).toHaveBeenCalledTimes(typeof failure === "number" ? 1 : 0);
    expect(
      Object.values(await repository.indexAttempts(current.id)),
    ).toMatchObject([{ status: "failed" }]);

    fetcher.mockResolvedValueOnce(
      Response.json({
        model: "text-embedding-3-large",
        data: [{ index: 0, embedding: vector }],
      }),
    );
    await expect(
      index(embeddingService("valid-key", fetcher)),
    ).resolves.toMatchObject({ indexed: 1 });
    expect(await repository.findSourceById(current.id)).toMatchObject({
      indexedContentHash: current.contentHash,
    });
    expect(
      Object.values(await repository.indexAttempts(current.id)),
    ).toMatchObject([{ status: "published", sequence: 2 }]);
  },
);

it.each(["rollback", "committed"])(
  "resolves an indexing attempt after a publication error (%s)",
  async (outcome) => {
    const current = await source("Publication recovery");
    const fetcher = embeddingFetch();
    fetcher.mockImplementation(async () =>
      Response.json({
        model: "text-embedding-3-large",
        data: [{ index: 0, embedding: vector }],
      }),
    );
    const service = embeddingService("valid-key", fetcher);
    const publish = service.source.publishChunks.bind(service.source);
    jest
      .spyOn(service.source, "publishChunks")
      .mockImplementationOnce(async (id, hash, chunks, claim) => {
        if (outcome === "rollback") {
          return publish(id, hash, [{ ...chunks[0], embedding: [1] }], claim);
        }
        await publish(id, hash, chunks, claim);
        throw new Error("Lost publication acknowledgment");
      });
    await expect(service.reindexSource(current.id)).rejects.toThrow();
    const committed = outcome === "committed";
    expect(
      Object.values(await repository.indexAttempts(current.id)),
    ).toMatchObject([{ status: committed ? "published" : "failed" }]);
    await expect(
      embeddingService("valid-key", fetcher).indexAuthorizedSource({
        sourceId: current.id,
      }),
    ).resolves.toMatchObject({ indexed: committed ? 0 : 1 });
    expect(fetcher).toHaveBeenCalledTimes(committed ? 1 : 2);
    expect(await repository.findSourceById(current.id)).toMatchObject({
      indexedContentHash: current.contentHash,
    });
  },
);

it.each(["disconnect", 408, 503, "invalid response"] as const)(
  "blocks a second provider call when the embedding outcome is unknown (%s)",
  async (failure) => {
    const current = await source("Unconfirmed embedding");
    const fetcher = embeddingFetch();
    if (failure === "disconnect") {
      fetcher.mockRejectedValueOnce(new Error("connection lost after sending"));
    } else {
      fetcher.mockResolvedValueOnce(
        new Response("invalid", {
          status: typeof failure === "number" ? failure : 200,
        }),
      );
    }
    await expect(
      embeddingService("first-key", fetcher).reindexSource(current.id),
    ).rejects.toMatchObject({ status: 503 });
    await expect(
      embeddingService("new-key", fetcher).reindexSource(current.id),
    ).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining("outcome is unknown"),
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  },
);

it("does not resend a rejected request from a worker that read the Source before the failure", async () => {
  const current = await source("Concurrent embedding rejection");
  const fetcher = embeddingFetch();
  fetcher.mockResolvedValueOnce(new Response(null, { status: 429 }));
  const first = embeddingService("first-key", fetcher);
  const second = embeddingService("first-key", fetcher);
  const claim = second.source.claimIndex.bind(second.source);
  jest
    .spyOn(second.source, "claimIndex")
    .mockImplementationOnce(async (props) => {
      await expect(first.reindexSource(current.id)).rejects.toMatchObject({
        status: 503,
      });
      return claim(props);
    });
  await expect(second.reindexSource(current.id)).rejects.toThrow(
    "indexing attempt failed",
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("keeps a provider's 401 separate from the caller's search authorization", async () => {
  const fetcher = embeddingFetch();
  fetcher.mockResolvedValueOnce(
    new Response("private response", { status: 401 }),
  );
  await expect(
    embeddingService("wrong-key", fetcher).search({ query: "search" }),
  ).rejects.toMatchObject({
    status: 503,
    cause: expect.objectContaining({ status: 401 }),
  });
});

it("shares one indexing computation across independent Source services and permits a later explicit reindex", async () => {
  const current = await source("Shared index computation");
  const otherSource = createKnowledgeServices({ processing: false }).source;
  let release!: () => void;
  const allowEmbedding = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const startedEmbedding = new Promise<void>((resolve) => {
    started = resolve;
  });
  const embeddingClient = {
    embed: jest.fn(async () => vector),
    embedMany: jest.fn(async (texts: string[]) => texts.map(() => vector)),
    validateEmbedding: jest.fn(),
  };
  embeddingClient.embedMany.mockImplementationOnce(async (texts) => {
    started();
    await allowEmbedding;
    return texts.map(() => vector);
  });
  const first = new KnowledgeIndexer({ source: repository, embeddingClient });
  const second = new KnowledgeIndexer({ source: otherSource, embeddingClient });
  const args = { sourceId: current.id, force: true };
  const owner = first.index(args);
  await startedEmbedding;
  const claim = otherSource.claimIndex.bind(otherSource);
  let joined!: () => void;
  const joinedClaim = new Promise<void>((resolve) => {
    joined = resolve;
  });
  jest
    .spyOn(otherSource, "claimIndex")
    .mockImplementationOnce(async (props) => {
      const result = await claim(props);
      joined();
      return result;
    });
  const waiter = second.index(args);
  await joinedClaim;
  release();
  await expect(owner).resolves.toMatchObject({ indexed: 1 });
  await expect(waiter).resolves.toMatchObject({ indexed: 0, skipped: 1 });
  expect(embeddingClient.embedMany).toHaveBeenCalledTimes(1);
  await expect(second.index(args)).resolves.toMatchObject({ indexed: 1 });
  expect(embeddingClient.embedMany).toHaveBeenCalledTimes(2);
});

it("keeps a proposed Source edit searchable when the earlier embedding finishes afterward", async () => {
  const current = await source("Original searchable version");
  let release!: () => void;
  const allowEmbedding = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const startedEmbedding = new Promise<void>((resolve) => {
    started = resolve;
  });
  const embedMany = jest.fn(async (texts: string[]) => texts.map(() => vector));
  embedMany.mockImplementationOnce(async (texts) => {
    started();
    await allowEmbedding;
    return texts.map(() => vector);
  });
  const embeddingClient = {
    embed: jest.fn(async () => vector),
    embedMany,
    validateEmbedding: jest.fn(),
  };
  const indexer = new KnowledgeIndexer({ source: repository, embeddingClient });
  const earlier = expect(
    indexer.index({ sourceId: current.id }),
  ).rejects.toThrow("Source changed");
  await startedEmbedding;
  const otherSource = createKnowledgeServices({ processing: false }).source;
  const knowledge = new KnowledgeService({
    source: otherSource,
    embeddingClient,
  });
  try {
    await knowledge.updateSource({
      sourceId: current.id,
      content: "Published during the earlier provider call",
      expectedContentHash: current.contentHash,
    });
  } finally {
    release();
  }
  await earlier;
  const matches = await knowledge.searchAuthorizedSources({
    query: "published",
    sourceIds: [current.id],
  });
  expect(matches.map(({ text }) => text)).toEqual([
    "Published during the earlier provider call",
  ]);
});

it("leaves a legacy Source untouched during search and makes it searchable on explicit indexing", async () => {
  const legacy = await source("Original legacy text");
  const embeddingClient = {
    embed: jest.fn(async () => vector),
    embedMany: jest.fn(async (parts: string[]) => parts.map(() => vector)),
    validateEmbedding: jest.fn(),
  };
  const knowledge = new KnowledgeService({
    source: repository,
    embeddingClient,
  });
  const search = () =>
    knowledge.searchAuthorizedSources({
      sourceIds: [legacy.id],
      query: "legacy",
    });
  await expect(search()).resolves.toEqual([]);
  expect(embeddingClient.embedMany).not.toHaveBeenCalled();
  expect(embeddingClient.embed).not.toHaveBeenCalled();
  expect(await repository.findSourceById(legacy.id)).toMatchObject({
    indexedContentHash: null,
  });
  await knowledge.indexAuthorizedSource({ sourceId: legacy.id });
  expect((await search())[0]?.text).toBe("Original legacy text");
  expect(embeddingClient.embedMany).toHaveBeenCalledTimes(1);
  expect(embeddingClient.embed).toHaveBeenCalledTimes(1);
});

it("serves generic Source CRUD through effective services and refreshes a warm HTTP cache before a second client refetch", async () => {
  const { Hono } = await import("hono");
  const { createServer } = await import("node:http");
  const { createConsistencyRuntime, ExceptionFilter } =
    await import("@sps/shared-backend-api");
  const { App: SourceApp } =
    await import("@sps/knowledge/models/source/backend/app/api/src/lib/app");
  const { Controller: SourceController } =
    await import("@sps/knowledge/models/source/backend/app/api/src/lib/controller");
  const { Configuration: SourceConfiguration } =
    await import("@sps/knowledge/models/source/backend/app/api/src/lib/configuration");
  const { App: RelationApp } =
    await import("@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/app");
  const { Controller: RelationController } =
    await import("@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/controller");
  const { Configuration: RelationConfiguration } =
    await import("@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/configuration");
  let baseUrl = "";
  let sourceId = "";
  const runtime = createConsistencyRuntime({
    verifyAuthorization: async () => {},
  });
  const graph = createKnowledgeServices();
  const index = jest
    .spyOn(KnowledgeIndexer.prototype, "index")
    .mockRejectedValue(new Error("Embedding provider is offline"));
  const sourceApp = new SourceApp(
    new ExceptionFilter(),
    new SourceController(graph.source),
    new SourceConfiguration(),
  );
  const relationApp = new RelationApp(
    new ExceptionFilter(),
    new RelationController(graph.sourcesToFileStorageModuleFiles),
    new RelationConfiguration(),
  );
  await sourceApp.init();
  await relationApp.init();
  const app = new Hono();
  app.use(runtime.middleware());
  app.use(runtime.cache());
  app.route("/api/knowledge/sources", sourceApp.hono);
  app.route(
    "/api/knowledge/sources-to-file-storage-module-files",
    relationApp.hono,
  );
  const server = createServer(async (req, res) => {
    try {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(Buffer.from(part));
      const response = await app.fetch(
        new Request(baseUrl + req.url, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: ["GET", "HEAD"].includes(req.method || "GET")
            ? undefined
            : Buffer.concat(parts),
        }),
      );
      res.writeHead(
        response.status,
        Object.fromEntries(response.headers.entries()),
      );
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.statusCode = 500;
      res.end("Fixture server failure");
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = "http://127.0.0.1:" + (server.address() as any).port;
  try {
    const data = new FormData();
    data.set(
      "data",
      JSON.stringify({
        title: "HTTP fixture",
        slug: "knowledge-http-" + randomUUID(),
        content: "Before",
      }),
    );
    const created = await fetch(baseUrl + "/api/knowledge/sources", {
      method: "POST",
      body: data,
    });
    expect(created.status).toBe(201);
    const saved = ((await created.json()) as any).data;
    expect(saved).toMatchObject({
      contentHash: hashContent("Before"),
      indexedContentHash: null,
      lastIndexedAt: null,
    });
    sourceId = saved.id;
    sourceIds.push(sourceId);
    const read = jest.spyOn(graph.source, "findById");
    const url = baseUrl + "/api/knowledge/sources/" + sourceId;
    expect(((await (await fetch(url)).json()) as any).data.content).toBe(
      "Before",
    );
    await new Promise((resolve) => setImmediate(resolve));
    const reads = read.mock.calls.length;
    expect(((await (await fetch(url)).json()) as any).data.content).toBe(
      "Before",
    );
    expect(read.mock.calls.length).toBe(reads);
    const update = new FormData();
    update.set("data", JSON.stringify({ content: "After" }));
    expect((await fetch(url, { method: "PATCH", body: update })).status).toBe(
      200,
    );
    expect(((await (await fetch(url)).json()) as any).data).toMatchObject({
      content: "After",
      contentHash: hashContent("After"),
      indexedContentHash: null,
      lastIndexedAt: null,
    });
    const [file] = await db
      .insert(FileTable)
      .values({
        file: "/retained-legacy.svg",
        slug: "knowledge-http-svg-" + randomUUID(),
        adminTitle: "Legacy",
        alt: { und: "Legacy" },
        mimeType: "image/svg+xml",
        extension: "svg",
        size: 6,
        width: 0,
        height: 0,
      })
      .returning();
    fileIds.push(file.id);
    const link = new FormData();
    link.set(
      "data",
      JSON.stringify({ sourceId, fileStorageModuleFileId: file.id }),
    );
    const rejected = await fetch(
      baseUrl + "/api/knowledge/sources-to-file-storage-module-files",
      { method: "POST", body: link },
    );
    expect(rejected.status).toBe(400);
    expect(await repository.sourceFiles(sourceId)).toEqual([]);
    expect((await repository.findSourceById(sourceId))!.content).toBe("After");
    expect(
      await db.select().from(FileTable).where(eq(FileTable.id, file.id)),
    ).toHaveLength(1);
    expect(index).not.toHaveBeenCalled();
  } finally {
    server.closeIdleConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

describe("effective service boundaries and SVG policy", () => {
  async function storedFile(data: Partial<typeof FileTable.$inferInsert> = {}) {
    const [file] = await db
      .insert(FileTable)
      .values({
        file: "/knowledge-fixture-" + randomUUID() + ".png",
        adminTitle: "Fixture",
        alt: { en: "Fixture" },
        slug: "knowledge-service-file-" + randomUUID(),
        extension: "png",
        mimeType: "image/png",
        size: 3,
        width: 0,
        height: 0,
        ...data,
      })
      .returning();
    fileIds.push(file.id);
    return file;
  }
  it("invalidates derived content on an admin file link without starting a model call", async () => {
    const graph = createKnowledgeServices();
    const current = await source("Owner notes");
    await repository.publishChunks(current.id, current.contentHash, [
      chunk("Earlier material"),
    ]);
    const file = await storedFile({ extension: "txt", mimeType: "text/plain" });
    const { Service: Materials } = await import("../service/materials");
    const rebuild = jest
      .spyOn(Materials.prototype, "rebuild")
      .mockRejectedValue(new Error("Analysis unavailable"));
    const index = jest
      .spyOn(KnowledgeIndexer.prototype, "index")
      .mockRejectedValue(new Error("Index unavailable"));
    await graph.sourcesToFileStorageModuleFiles.create({
      data: { sourceId: current.id, fileStorageModuleFileId: file.id },
    });
    expect(await repository.findSourceById(current.id)).toMatchObject({
      content: "Owner notes",
      indexedContentHash: null,
      lastIndexedAt: null,
    });
    expect(
      (await repository.sourceFiles(current.id)).map(({ file }) => file.id),
    ).toEqual([file.id]);
    expect(rebuild).not.toHaveBeenCalled();
    expect(index).not.toHaveBeenCalled();
  });
  it.each([
    { extension: "svg", mimeType: "image/svg+xml" },
    { extension: "png", mimeType: "image/svg+xml" },
  ])(
    "rejects a new existing-File association before changing notes or index: %p",
    async (data) => {
      const current = await source("Confirmed notes");
      await repository.publishChunks(current.id, current.contentHash, [
        chunk("Confirmed index"),
      ]);
      const before = await repository.findSourceById(current.id);
      const file = await storedFile(data);
      await expect(
        repository.updateSourceWithAttachments({
          sourceId: current.id,
          content: "Must not save",
          fileIds: [file.id],
        }),
      ).rejects.toThrow("SVG");
      expect(await repository.findSourceById(current.id)).toEqual(before);
      expect(await repository.sourceFiles(current.id)).toEqual([]);
      expect(
        await db.select().from(FileTable).where(eq(FileTable.id, file.id)),
      ).toHaveLength(1);
    },
  );
  it("rejects SVG extension metadata when updating an attached stored File before altering Source content or index", async () => {
    const current = await source("Confirmed notes");
    const file = await storedFile();
    await repository.attachFiles(current.id, [file.id]);
    await repository.publishChunks(current.id, current.contentHash, [
      chunk("Confirmed index"),
    ]);
    const before = await repository.findSourceById(current.id);
    const updateFile = jest.spyOn(FileStorageFileService.prototype, "update");
    await expect(
      repository.mutateStoredFile({
        action: "update",
        id: file.id,
        data: { extension: "svg" },
      }),
    ).rejects.toThrow("SVG");
    expect(updateFile).not.toHaveBeenCalled();
    expect(await repository.findSourceById(current.id)).toEqual(before);
    expect(
      (await db.select().from(FileTable).where(eq(FileTable.id, file.id)))[0]
        .extension,
    ).toBe("png");
  });
  it("captures a committed File import when the subsequent effective relation service refuses attachment", async () => {
    const current = await source("Original notes");
    jest
      .spyOn(FileStorageFileService.prototype, "importPath")
      .mockImplementation(async function (this: FileStorageFileService, props) {
        const file = await this.create({
          data: {
            file: "/committed-import-" + randomUUID() + ".txt",
            slug: props.slug,
            adminTitle: "Imported fixture",
            alt: { en: "Fixture" },
            extension: "txt",
            mimeType: "text/plain",
            size: 3,
            width: 0,
            height: 0,
          },
        });
        fileIds.push(file.id);
        return file;
      });
    const graph = createKnowledgeServices({ processing: false });
    graph.sourcesToFileStorageModuleFiles.create = jest.fn(async () => {
      throw new Error("Import attachment policy refused");
    });
    await expect(
      graph.source.ensureFileForSource({
        sourceId: current.id,
        filePath: "fixture-" + randomUUID() + ".txt",
      }),
    ).rejects.toThrow("Import attachment policy refused");
    const fileKey = scopeDependencyKey(
      resourceIdentity(FileTable),
      "id",
      fileIds.at(-1)!,
    );
    expect(
      BigInt((await consistency.versions([fileKey]))[fileKey]),
    ).toBeGreaterThan(0n);
    expect(await repository.sourceFiles(current.id)).toEqual([]);
    expect((await repository.findSourceById(current.id))!.content).toBe(
      "Original notes",
    );
  });
  it("rejects renamed SVG bytes through generic relation CRUD without deleting the original File", async () => {
    const current = await source("Original notes");
    const file = await storedFile();
    jest
      .spyOn(FileStorageFileService.prototype, "readBytes")
      .mockResolvedValue(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      );
    const services = createKnowledgeServices({
      processing: false,
    });
    await expect(
      services.sourcesToFileStorageModuleFiles.create({
        data: {
          sourceId: current.id,
          fileStorageModuleFileId: file.id,
        },
      }),
    ).rejects.toThrow("SVG");
    expect(await repository.sourceFiles(current.id)).toEqual([]);
    expect((await repository.findSourceById(current.id))!.content).toBe(
      "Original notes",
    );
    expect(
      (await db.select().from(FileTable).where(eq(FileTable.id, file.id)))[0]
        .mimeType,
    ).toBe("image/png");
  });
  it("projects a legacy renamed SVG as blocked without rewriting the stored File", async () => {
    const current = await source("Human notes");
    const file = await storedFile();
    await db
      .insert(SourceFileTable)
      .values({ sourceId: current.id, fileStorageModuleFileId: file.id });
    jest
      .spyOn(FileStorageFileService.prototype, "readBytes")
      .mockResolvedValue(Buffer.from("<svg/>"));
    expect((await repository.sourceFiles(current.id))[0].file.mimeType).toBe(
      "image/svg+xml",
    );
    expect(
      (await db.select().from(FileTable).where(eq(FileTable.id, file.id)))[0]
        .mimeType,
    ).toBe("image/png");
    await repository.setFiles(current.id, []);
    expect(
      await db.select().from(FileTable).where(eq(FileTable.id, file.id)),
    ).toHaveLength(1);
  });
  it("rolls back notes and index when the effective relation service refuses the link", async () => {
    const current = await source("Protected notes");
    await repository.publishChunks(current.id, current.contentHash, [
      chunk("Protected index"),
    ]);
    const before = await repository.findSourceById(current.id);
    const file = await storedFile();
    const base = createKnowledgeServices({
      processing: false,
    });
    const relation = base.sourcesToFileStorageModuleFiles;
    const refuse = jest.fn(async () => {
      throw new Error("Child service policy refused attachment");
    });
    relation.create = refuse;
    const services = createKnowledgeServices({
      sourcesToFileStorageModuleFiles: relation,
      processing: false,
    });
    await expect(
      services.source.updateSourceWithAttachments({
        sourceId: current.id,
        content: "Must roll back",
        fileIds: [file.id],
      }),
    ).rejects.toThrow("Child service policy");
    expect(refuse).toHaveBeenCalledTimes(1);
    expect(await repository.findSourceById(current.id)).toEqual(before);
    expect(await repository.sourceFiles(current.id)).toEqual([]);
    expect(
      (
        await repository.searchChunks({
          embedding: vector,
          topK: 5,
          sourceIds: [current.id],
        })
      )[0].text,
    ).toBe("Protected index");
  });
});

describe("Knowledge Source transactions", () => {
  it("uses the startup create override inside findOrCreate", async () => {
    const inheritedCreate = StartupSourceService.prototype.create;
    jest
      .spyOn(StartupSourceService.prototype, "create")
      .mockImplementation(function (this: StartupSourceService, props) {
        return inheritedCreate.call(this, {
          data: { ...props.data, description: "Added by the project service" },
        });
      });

    const result = await repository.findOrCreate({
      data: {
        slug: `knowledge-test-${randomUUID()}`,
        title: "Project override",
        content: "Test source",
      },
    });
    sourceIds.push(result.entity.id);

    expect(result.statusCode).toBe(201);
    const stored = await repository.findById({ id: result.entity.id });
    expect(stored?.description).toBe("Added by the project service");
  });

  it("reuses one Source across concurrent preserved upserts of the same document slug", async () => {
    const slug = `knowledge-concurrent-document-${randomUUID()}`;
    const saved = await Promise.all(
      Array.from({ length: 6 }, async (_, index) => {
        const item = await repository.upsertSourceBySlug(
          {
            slug,
            title: "Concurrent document",
            content: `Confirmed draft ${index}`,
          },
          true,
        );
        if (item && !sourceIds.includes(item.id)) sourceIds.push(item.id);
        return item;
      }),
    );
    expect(new Set(saved.map((item) => item!.id)).size).toBe(1);
    expect(new Set(saved.map((item) => item!.content)).size).toBe(1);
    const rows = await db
      .select()
      .from(SourceTable)
      .where(eq(SourceTable.slug, slug));
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(saved[0]!.id);
  });

  it("preserves confirmed content and index when a staged attachment was deleted", async () => {
    const current = await source("Original confirmed notes");
    await repository.publishChunks(current.id, current.contentHash, [
      chunk(current.content),
    ]);
    const before = await repository.findSourceById(current.id);
    const files = await db
      .insert(FileTable)
      .values(
        [0, 1].map((index) => ({
          file: `/staged-${index}.txt`,
          adminTitle: "Staged",
          alt: { en: "Staged" },
          slug: `knowledge-staged-${randomUUID()}`,
          extension: "txt",
          mimeType: "text/plain",
          size: 3,
          width: 0,
          height: 0,
        })),
      )
      .returning();
    fileIds.push(...files.map((file) => file.id));
    await db.delete(FileTable).where(eq(FileTable.id, files[1].id));
    await expect(
      repository.updateSource({
        sourceId: current.id,
        title: "Changed title",
        content: "Changed notes",
        expectedContentHash: before!.contentHash,
        fileIds: files.map((file) => file.id),
      }),
    ).rejects.toMatchObject({
      message: "Stored file was not found.",
      code: "KNOWLEDGE_FILES_NOT_FOUND",
      fileIds: [files[1].id],
    });
    const after = await repository.findSourceById(current.id);
    expect(after).toEqual(before);
    expect(await repository.sourceFiles(current.id)).toEqual([]);
    expect(
      (
        await repository.searchChunks({
          embedding: vector,
          topK: 5,
          sourceIds: [current.id],
        })
      ).map((item) => item.text),
    ).toEqual([current.content]);
  });

  it("commits notes and appended attachments together and preserves notes through invalidation", async () => {
    const current = await source("Old notes");
    const [file] = await db
      .insert(FileTable)
      .values({
        file: "/atomic.txt",
        adminTitle: "Atomic",
        alt: { en: "Atomic" },
        slug: `knowledge-atomic-${randomUUID()}`,
        extension: "txt",
        mimeType: "text/plain",
        size: 3,
        width: 0,
        height: 0,
      })
      .returning();
    fileIds.push(file.id);
    const updated = await repository.updateSourceWithAttachments({
      sourceId: current.id,
      content: "New confirmed notes",
      expectedContentHash: current.contentHash,
      fileIds: [file.id, file.id],
    });
    expect(updated?.attachmentsChanged).toBe(true);
    expect(updated?.source.content).toBe("New confirmed notes");
    expect(updated?.source.contentHash).toBe(
      hashContent("New confirmed notes"),
    );
    expect(updated?.source.indexedContentHash).toBeNull();
    expect(
      (await repository.sourceFiles(current.id)).map((item) => item.file.id),
    ).toEqual([file.id]);
    expect(
      (
        await repository.updateSourceWithAttachments({
          sourceId: current.id,
          content: "New confirmed notes",
          fileIds: [file.id],
        })
      )?.attachmentsChanged,
    ).toBe(false);
  });
  async function checkIndex(run: (scope: typeof repository) => Promise<void>) {
    const rollback = new Error("Roll back Knowledge index fixtures");
    await repository
      .withTransaction(async (scope) => {
        await run(scope);
        throw rollback;
      })
      .catch((error: unknown) => {
        if (error !== rollback) throw error;
      });
  }

  it.each(["source", "link", "chunk"])(
    "hides search results until the deleted %s is restored",
    (target) =>
      checkIndex(async (scope) => {
        const current = await scope.create({
          data: {
            slug: randomUUID(),
            title: "Test",
            content: "Restorable text",
          },
        });
        const embeddingIndex = randomUUID();
        await scope.publishChunks(current.id, current.contentHash, [
          { ...chunk("Restorable text"), metadata: { embeddingIndex } },
        ]);
        const query = { embedding: vector, embeddingIndex, topK: 1 };
        const scoped = { ...query, sourceIds: [current.id] };
        const [hit] = await scope.searchChunks(scoped);
        expect(hit.sourceId).toBe(current.id);
        const chunks = scope.module.chunk;
        const links = scope.module.sourcesToChunks;
        const [link] = await links.forSources(scoped.sourceIds);
        const record =
          target === "source" ? scope : target === "link" ? links : chunks;
        const id =
          target === "source"
            ? current.id
            : target === "link"
              ? link.id
              : hit.id;
        const hidden = await record.delete({ id });
        await expect(scope.searchChunks(query)).resolves.toEqual([]);
        await expect(scope.searchChunks(scoped)).resolves.toEqual([]);
        await expect(
          scope.hasEmbeddingIndex(scoped.sourceIds, embeddingIndex),
        ).resolves.toBe(false);
        await expect(
          scope.findNeighborChunks({
            seeds: [{ sourceId: current.id, chunkIndex: hit.chunkIndex }],
            embeddingIndex,
            window: 1,
          }),
        ).resolves.toEqual([]);
        if (target !== "chunk") {
          await expect(chunks.findById({ id: hit.id })).resolves.toMatchObject({
            id: hit.id,
          });
        }
        await record.restore({
          id,
          deletedAt: hidden.deletedAt!.toISOString(),
        });
        await expect(scope.searchChunks(query)).resolves.toEqual([hit]);
        await expect(
          scope.hasEmbeddingIndex(scoped.sourceIds, embeddingIndex),
        ).resolves.toBe(true);
      }),
  );

  it("isolates profile scopes and excludes the old index immediately after a content edit", async () => {
    const first = await source("Первый текст"),
      second = await source("Второй текст");
    await repository.publishChunks(first.id, first.contentHash, [
      chunk("Первый текст"),
    ]);
    await repository.publishChunks(second.id, second.contentHash, [
      chunk("Второй текст"),
    ]);
    const globalResult = await repository.searchChunks({
      embedding: vector,
      topK: 100,
    });
    expect(globalResult.map((item) => item.sourceId)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    const result = await repository.searchChunks({
      embedding: vector,
      topK: 10,
      sourceIds: [first.id],
    });
    expect(result.map((item) => item.sourceId)).toEqual([first.id]);
    await repository.updateSource({
      sourceId: first.id,
      content: "Новая редакция",
    });
    expect(
      await repository.searchChunks({
        embedding: vector,
        topK: 10,
        sourceIds: [first.id],
      }),
    ).toEqual([]);
    expect(
      (await repository.searchChunks({ embedding: vector, topK: 100 })).map(
        (item) => item.sourceId,
      ),
    ).not.toContain(first.id);
    expect(
      await repository.publishChunks(first.id, first.contentHash, [
        chunk("Устаревшая редакция"),
      ]),
    ).toBe(false);
    const current = await repository.findSourceById(first.id);
    await repository.publishChunks(first.id, current!.contentHash, [
      chunk("Новая редакция"),
    ]);
    expect(
      (
        await repository.searchChunks({
          embedding: vector,
          topK: 10,
          sourceIds: [first.id],
        })
      )[0].text,
    ).toBe("Новая редакция");
  });

  it("reads personal notes only through an authorized OpenAI index scope", async () => {
    const shared = await source("Shared verified fact");
    const personal = await repository.upsertSourceBySlug({
      slug: `knowledge-personal-${randomUUID()}`,
      title: "Personal note",
      content: "Personal verified fact",
      variant: "customer-memory",
    });
    sourceIds.push(personal.id);
    const embeddingIndex = "openai:text-embedding-3-large:768:v1";
    // Keep both candidates equally close without tying with earlier tests
    // that published the same model and vector into the global top ten.
    const scopeVector = [...vector].reverse();
    await repository.publishChunks(shared.id, shared.contentHash, [
      {
        ...chunk("Shared verified fact"),
        embedding: scopeVector,
        metadata: { embeddingIndex },
      },
    ]);
    await repository.publishChunks(personal.id, personal.contentHash, [
      {
        ...chunk("Personal verified fact"),
        embedding: scopeVector,
        metadata: { embeddingIndex },
      },
      { ...chunk("Old unknown vector"), chunkIndex: 1 },
      {
        ...chunk("Previous OpenAI model"),
        chunkIndex: 2,
        metadata: { embeddingIndex: "openai:text-embedding-3-small:768:v1" },
      },
    ]);

    const query = { embedding: scopeVector, embeddingIndex, topK: 10 };
    const global = await repository.searchChunks(query);
    expect(global.map(({ sourceId }) => sourceId)).toContain(shared.id);
    expect(global.map(({ sourceId }) => sourceId)).not.toContain(personal.id);
    await expect(
      repository.searchChunks({ ...query, sourceIds: [personal.id] }),
    ).resolves.toEqual([]);
    const hits = await repository.searchChunks({
      ...query,
      sourceIds: [personal.id],
      includeCustomerMemory: true,
    });
    expect(hits).toEqual([
      expect.objectContaining({
        text: "Personal verified fact",
        sourceId: personal.id,
        sourceVersion: personal.contentHash,
      }),
    ]);

    const seeds = [
      {
        sourceId: personal.id,
        sourceVersion: personal.contentHash,
        chunkIndex: 0,
      },
    ];
    await expect(
      repository.findNeighborChunks({ seeds, embeddingIndex, window: 2 }),
    ).resolves.toEqual([]);
    await expect(
      repository.findNeighborChunks({
        seeds,
        embeddingIndex,
        window: 2,
        includeCustomerMemory: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        text: "Personal verified fact",
        sourceVersion: personal.contentHash,
      }),
    ]);
    const legacy = await repository.searchChunks({
      embedding: scopeVector,
      topK: 10,
      sourceIds: [shared.id],
    });
    expect(legacy).toEqual([]);
  });

  it("rolls back chunk replacement when an insert fails", async () => {
    const current = await source("Атомарный индекс");
    await repository.publishChunks(current.id, current.contentHash, [
      chunk("Сохранённый индекс"),
    ]);
    const invalid = { ...chunk("Неполный индекс"), embedding: [1] };
    await expect(
      repository.publishChunks(current.id, current.contentHash, [
        chunk("First partial chunk"),
        invalid,
      ]),
    ).rejects.toThrow();
    expect(
      (
        await repository.searchChunks({
          embedding: vector,
          topK: 5,
          sourceIds: [current.id],
        })
      ).map((item) => item.text),
    ).toEqual(["Сохранённый индекс"]);
  });

  it("invalidates file content atomically, rejects a former file snapshot, and preserves stored files on Source deletion", async () => {
    const current = await source(
      assembleContent("Мой контекст", "Описание прежнего файла"),
    );
    const [file] = await db
      .insert(FileTable)
      .values({
        file: "/test.txt",
        adminTitle: "Test",
        alt: { en: "Test" },
        slug: `knowledge-file-${randomUUID()}`,
        extension: "txt",
        mimeType: "text/plain",
        size: 3,
        width: 0,
        height: 0,
      })
      .returning();
    fileIds.push(file.id);
    await repository.attachFiles(current.id, [file.id]);
    const reset = await repository.findSourceById(current.id);
    const snapshot = JSON.stringify(
      (await repository.sourceFiles(current.id)).map(({ relation, file }) => [
        relation.id,
        relation.fileStorageModuleFileId,
        relation.orderIndex,
        file.updatedAt,
      ]),
    );
    await repository.setFiles(current.id, []);
    expect(
      await repository.saveAnalyzedContent({
        sourceId: current.id,
        expectedContentHash: reset!.contentHash,
        fileSnapshot: snapshot,
        content: "Устаревший анализ",
      }),
    ).toBeNull();
    expect((await repository.findSourceById(current.id))!.content).toBe(
      "Мой контекст",
    );
    expect(
      (await repository.findSourceById(current.id))!.indexedContentHash,
    ).toBeNull();
    await repository.deleteSourceWithDerivedData(current.id);
    expect(
      await db.select().from(FileTable).where(eq(FileTable.id, file.id)),
    ).toHaveLength(1);
  });

  it("invalidates every Source before a shared stored File is updated or deleted", async () => {
    const first = await source("Первый контекст"),
      second = await source("Второй контекст");
    const [file] = await db
      .insert(FileTable)
      .values({
        file: "/shared-test.txt",
        adminTitle: "Shared",
        alt: { en: "Shared" },
        slug: `knowledge-file-${randomUUID()}`,
        extension: "txt",
        mimeType: "text/plain",
        size: 3,
        width: 0,
        height: 0,
      })
      .returning();
    fileIds.push(file.id);
    for (const item of [first, second]) {
      await repository.attachFiles(item.id, [file.id]);
      const updated = await repository.updateSource({
        sourceId: item.id,
        content: assembleContent(item.content, "Сведения общего файла"),
      });
      await repository.publishChunks(item.id, updated!.contentHash, [
        chunk("Сведения общего файла"),
      ]);
    }
    const updated = await repository.mutateStoredFile({
      action: "update",
      id: file.id,
      data: { alt: { en: "Updated" } },
    });
    expect(updated.sourceIds.sort()).toEqual([first.id, second.id].sort());
    for (const item of [first, second]) {
      expect((await repository.findSourceById(item.id))!.content).toBe(
        item.content,
      );
      expect(
        await repository.searchChunks({
          embedding: vector,
          topK: 10,
          sourceIds: [item.id],
        }),
      ).toEqual([]);
      expect(await repository.sourceFiles(item.id)).toHaveLength(1);
    }
    const scheduleCleanup = jest
      .spyOn(PublicUpload.prototype, "scheduleCleanup")
      .mockResolvedValue(undefined);
    const removed = await repository.mutateStoredFile({
      action: "delete",
      id: file.id,
    });
    expect(scheduleCleanup).not.toHaveBeenCalled();
    expect(
      await db.select().from(FileTable).where(eq(FileTable.id, file.id)),
    ).toMatchObject([{ deletedAt: expect.any(Date) }]);
    expect(removed.sourceIds.sort()).toEqual([first.id, second.id].sort());
    for (const item of [first, second]) {
      expect(await repository.sourceFiles(item.id)).toEqual([]);
      expect((await repository.findSourceById(item.id))!.content).toBe(
        item.content,
      );
    }
  });

  it("rejects a stale attachment edit without removing files added concurrently", async () => {
    const current = await source("Сохранённый контекст");
    const files = await db
      .insert(FileTable)
      .values(
        [0, 1].map((index) => ({
          file: `/attachment-${index}.txt`,
          adminTitle: "Test",
          alt: { en: "Test" },
          slug: `knowledge-file-${randomUUID()}`,
          extension: "txt",
          mimeType: "text/plain",
          size: 3,
          width: 0,
          height: 0,
        })),
      )
      .returning();
    fileIds.push(...files.map((file) => file.id));
    await repository.attachFiles(current.id, [files[0].id]);
    const previousIds = (await repository.sourceFiles(current.id)).map(
      ({ file }) => file.id,
    );
    await repository.attachFiles(current.id, [files[1].id]);

    await expect(
      repository.setFiles(current.id, [], previousIds),
    ).rejects.toThrow("attachments changed");
    expect(
      (await repository.sourceFiles(current.id)).map(({ file }) => file.id),
    ).toEqual(files.map((file) => file.id));
    expect((await repository.findSourceById(current.id))!.content).toBe(
      "Сохранённый контекст",
    );
  });

  it("omits stale and personal sources before ranking and clears obsolete fragments on reindex", () =>
    checkIndex(async (scope) => {
      const embeddingIndex = randomUUID();
      const query = { embedding: vector, embeddingIndex, topK: 1 };
      const entry = (text: string) => ({
        ...chunk(text),
        metadata: { embeddingIndex },
      });
      async function index(
        title: string,
        variant = "default",
        embedding = vector,
      ) {
        const owner = await scope.create({
          data: { slug: randomUUID(), title, content: title, variant },
        });
        await scope.publishChunks(owner.id, owner.contentHash, [
          { ...entry(title), embedding },
        ]);
        const [link] = await scope.module.sourcesToChunks.forSources([
          owner.id,
        ]);
        return link;
      }
      const old = await index("Original index");
      const privateLink = await index("Private index", "customer-memory");
      const publicLink = await index("Current index", "default", [
        1,
        0.1,
        ...vector.slice(2),
      ]);
      const changed = await scope.updateSource({
        sourceId: old.sourceId,
        content: "Updated",
      });
      expect(await scope.searchChunks(query)).toMatchObject([
        { id: publicLink.chunkId },
      ]);
      expect(
        await scope.searchChunks({
          ...query,
          sourceIds: [privateLink.sourceId],
          includeCustomerMemory: true,
        }),
      ).toMatchObject([{ id: privateLink.chunkId }]);

      const links = scope.module.sourcesToChunks;
      const chunks = scope.module.chunk;
      await links.delete({ id: old.id });
      await links.removeUnlinkedChunks([old.chunkId]);
      expect(await chunks.findById({ id: old.chunkId })).toMatchObject({
        id: old.chunkId,
      });
      await scope.publishChunks(old.sourceId, changed!.contentHash, [
        entry("Updated"),
      ]);
      expect(await scope.searchChunks(query)).toMatchObject([
        { sourceId: old.sourceId, text: "Updated" },
      ]);
      for (const params of [undefined, { deleted: "only" as const }]) {
        expect(await chunks.findById({ id: old.chunkId, params })).toBeFalsy();
        expect(await links.findById({ id: old.id, params })).toBeFalsy();
      }
    }));

  it("keeps a standalone chunk after destroying its source without a cascade", () =>
    checkIndex(async (scope) => {
      const saved = await scope.create({
        data: { slug: randomUUID(), title: "Test", content: "Notes" },
      });
      const embeddingIndex = randomUUID();
      const query = { embedding: vector, embeddingIndex, topK: 1 };
      await scope.publishChunks(saved.id, saved.contentHash, [
        { ...chunk("Notes"), metadata: { embeddingIndex } },
      ]);
      const [hit] = await scope.searchChunks(query);
      const hidden = await scope.delete({ id: saved.id });
      await scope.destroy({
        id: saved.id,
        deletedAt: hidden.deletedAt!.toISOString(),
        confirm: true,
      });
      expect(await scope.module.chunk.findById({ id: hit.id })).toMatchObject({
        id: hit.id,
      });
      expect(await scope.searchChunks(query)).toEqual([]);
    }));

  it("restores only the source’s own cascade and keeps an independent index searchable", () =>
    checkIndex(async (scope) => {
      const embeddingIndex = randomUUID();
      const query = { embedding: vector, embeddingIndex, topK: 5 };
      const chunks = scope.module.chunk;
      const links = scope.module.sourcesToChunks;
      async function index(title: string, count: number) {
        const owner = await scope.create({
          data: { slug: randomUUID(), title, content: "Shared material" },
        });
        await scope.publishChunks(
          owner.id,
          owner.contentHash,
          Array.from({ length: count }, (_, chunkIndex) => ({
            ...chunk("Shared material"),
            chunkIndex,
            metadata: { embeddingIndex },
          })),
        );
        return owner.id;
      }
      const first = await index("Copy A", 2);
      const second = await index("Copy B", 1);
      const [owned, separate] = await links.forSources([first]);
      const [other] = await links.forSources([second]);
      const earlier = await chunks.delete({ id: separate.chunkId });
      const count = () =>
        chunks.count({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: [owned.chunkId, separate.chunkId, other.chunkId],
                },
              ],
            },
          },
        });
      const trash = { deleted: "only" as const };
      expect(await count()).toBe(2);

      const hidden = await scope.deleteSourceWithDerivedData(first);
      expect(await count()).toBe(1);
      expect(
        await chunks.findById({ id: owned.chunkId, params: trash }),
      ).toMatchObject({ id: owned.chunkId });
      expect(
        await links.findById({ id: owned.id, params: trash }),
      ).toMatchObject({ id: owned.id });
      expect(await scope.searchChunks(query)).toMatchObject([
        { id: other.chunkId, sourceId: second },
      ]);
      await scope.restore({
        id: first,
        deletedAt: hidden!.deletedAt!.toISOString(),
      });
      expect(await count()).toBe(2);
      expect(
        await scope.searchChunks({ ...query, sourceIds: [first] }),
      ).toMatchObject([{ id: owned.chunkId }]);
      expect(
        await chunks.findById({ id: separate.chunkId, params: trash }),
      ).toMatchObject({ deletedAt: earlier.deletedAt });

      const removed = await scope.delete({ id: first, cascade: true });
      await scope.destroy({
        id: first,
        deletedAt: removed.deletedAt!.toISOString(),
        confirm: true,
      });
      const remains = await chunks.findById({
        id: owned.chunkId,
        params: trash,
      });
      await chunks.destroy({
        id: owned.chunkId,
        deletedAt: remains!.deletedAt!.toISOString(),
        confirm: true,
      });
      expect(
        await chunks.findById({ id: owned.chunkId, params: trash }),
      ).toBeFalsy();
      expect(await scope.searchChunks(query)).toMatchObject([
        { id: other.chunkId },
      ]);
    }));

  it("rejects indexing when the Source was deleted", async () => {
    const current = await source("Материал для удаления");
    await repository.deleteSourceWithDerivedData(current.id);
    expect(
      await repository.publishChunks(current.id, current.contentHash, [
        chunk("Нельзя публиковать"),
      ]),
    ).toBe(false);
  });
});

it("guards attachment removal by Source version, invalidates the old index, and retains original file records", async () => {
  const current = await source("Original notes");
  const files = await db
    .insert(FileTable)
    .values(
      [0, 1].map((index) => ({
        file: `/detach-${index}.txt`,
        adminTitle: `Detach ${index}`,
        alt: { en: "" },
        slug: `knowledge-detach-${randomUUID()}`,
        extension: "txt",
        mimeType: "text/plain",
        size: 3,
        width: 0,
        height: 0,
      })),
    )
    .returning();
  fileIds.push(...files.map((file) => file.id));
  await repository.attachFiles(
    current.id,
    files.map((file) => file.id),
  );
  const before = (await repository.findSourceById(current.id))!;
  await repository.publishChunks(current.id, before.contentHash, [
    chunk("Previously indexed files"),
  ]);
  await expect(
    repository.setFiles(
      current.id,
      [files[1].id],
      files.map((file) => file.id),
      "stale-hash",
    ),
  ).rejects.toThrow("Conflict error");
  expect(
    (await repository.sourceFiles(current.id)).map((item) => item.file.id),
  ).toEqual(files.map((file) => file.id));
  await repository.setFiles(
    current.id,
    [files[1].id],
    files.map((file) => file.id),
    before.contentHash,
  );
  expect(
    (await repository.sourceFiles(current.id)).map((item) => item.file.id),
  ).toEqual([files[1].id]);
  expect((await repository.findSourceById(current.id))!.content).toBe(
    "Original notes",
  );
  expect(
    await repository.searchChunks({
      embedding: vector,
      topK: 5,
      sourceIds: [current.id],
    }),
  ).toEqual([]);
  expect(
    await db.select().from(FileTable).where(eq(FileTable.id, files[0].id)),
  ).toHaveLength(1);
  await expect(
    repository.setFiles(
      current.id,
      [],
      files.map((file) => file.id),
    ),
  ).rejects.toThrow("attachments changed");
  expect(
    (await repository.sourceFiles(current.id)).map((item) => item.file.id),
  ).toEqual([files[1].id]);
});
