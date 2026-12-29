/**
 * BDD Suite: file visibility and access changes
 * Given stored metadata and a public asset
 * When a member or guest reads a file before and after a grant changes
 * Then only the current grant authorizes the requested metadata and bytes.
 */
import { createHash, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { openAsBlob } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  PUBLIC_ASSET_REVISION_CONTEXT_KEY,
  RBAC_PUBLIC_CONTEXT_KEY,
} from "@sps/shared-utils";
import { HTTPException } from "hono/http-exception";
import {
  configureRecordAccess,
  withConsistencyDatabase,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table } from "@sps/file-storage/models/file/backend/repository/database";
import { PrivateDirectory } from "@sps/providers-file-storage";
import sharp from "sharp";
import {
  publicPublicationImagePath,
  route,
} from "@sps/file-storage/models/file/sdk/model";
import { Configuration } from "../../../configuration";
import { Repository } from "../../../repository";
import { Service } from "../../../service";
import { Handler as PublicAsset } from "../public-asset";
import { App } from "../../../app";
import { Controller } from "..";

// A deployed API keeps uploads on a volume and also serves bundled assets.
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  FILE_STORAGE_FOLDER: "file-storage/dynamic",
}));

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>';
const originalBun = Object.getOwnPropertyDescriptor(globalThis, "Bun");

afterEach(() => {
  jest.restoreAllMocks();
  if (originalBun) Object.defineProperty(globalThis, "Bun", originalBun);
  else Reflect.deleteProperty(globalThis, "Bun");
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

function fileRecord() {
  const id = randomUUID();
  return {
    id,
    file: "/file-storage/static/" + id + ".svg",
    slug: "logo-" + id,
    adminTitle: "Logo",
    mimeType: "image/svg+xml",
    variant: "default",
    createdAt: new Date(),
    updatedAt: new Date(),
    size: svg.length,
    width: 8,
    height: 8,
    containerClassName: null,
    className: null,
    extension: "svg",
    alt: null,
  };
}

async function fixture() {
  const repository = new Repository(new Configuration());
  const service = new Service(repository);
  const member = new Set<string>();
  const guest = new Set<string>();
  configureRecordAccess({
    visibility: async (c) => (resource, column) => {
      const granted =
        c?.req.header("Authorization") === "Bearer member" ? member : guest;
      return resource === route && granted.size
        ? inArray(column, [...granted])
        : sql`false`;
    },
  });
  const app = new App(
    {
      catch: async (error, c) => {
        if (!(error instanceof HTTPException)) throw error;
        return c.json({ error: error.message }, error.status);
      },
    },
    new Controller(service),
    {} as never,
  );
  await app.init();
  const assetApp = new Hono<{
    Variables: {
      [RBAC_PUBLIC_CONTEXT_KEY]: boolean;
      [PUBLIC_ASSET_REVISION_CONTEXT_KEY]: () => number | undefined;
    };
  }>();
  const api = new Hono<{ Variables: { [RBAC_PUBLIC_CONTEXT_KEY]: boolean } }>();
  api.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, !c.req.header("Authorization"));
    await next();
  });
  api.route(route, app.hono);
  const delivery: { revision?: number } = {};
  assetApp.use(async (c, next) => {
    if (!c.req.header("Authorization")) {
      c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
      c.set(PUBLIC_ASSET_REVISION_CONTEXT_KEY, () => delivery.revision);
    }
    await next();
  });
  const asset = new PublicAsset(service);
  assetApp.on(["GET", "HEAD"], "/public/:name{.+}", (c) => asset.execute(c));
  const read = (url: string, method = "GET", signedIn = true) =>
    (url.startsWith("/public/") ? assetApp : api).request(
      url.startsWith("/public/") ? url : route + url.replace(/^\/(?=\?|$)/, ""),
      {
        method,
        headers: signedIn ? { Authorization: "Bearer member" } : {},
      },
    );
  return { member, guest, read, repository, service, delivery, assetApp };
}

async function withFiles(
  run: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>,
) {
  const f = await fixture();
  const rollback = new Error("Rollback file fixtures");
  try {
    await f.repository.db.transaction(async (tx) =>
      withConsistencyDatabase(tx, async () => {
        await run(f);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function withSvg(
  run: (file: ReturnType<typeof fileRecord>, location: string) => Promise<void>,
) {
  const dir = await fs.mkdtemp(
    path.join(process.cwd(), "apps/api/public/exact-read-"),
  );
  try {
    const location = path.join(dir, "logo.svg");
    await fs.writeFile(location, svg);
    await run(
      { ...fileRecord(), file: `/${path.basename(dir)}/logo.svg` },
      await fs.realpath(location),
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

it("serves localized alternative text to a guest for both newly seeded and previously imported images", async () => {
  const directory = await fs.mkdtemp(path.join(tmpdir(), "sps-file-seed-"));
  try {
    await withFiles(async ({ guest, repository, read }) => {
      const current = fileRecord();
      const previous = fileRecord();
      const alt = "Service cover";
      await repository.db
        .insert(Table)
        .values({ ...previous, alt: sql`to_jsonb(${alt}::text)` });
      await fs.writeFile(
        path.join(directory, current.id + ".json"),
        JSON.stringify({ ...current, alt }),
      );
      const config = new Configuration();
      config.repository.dump.directory = directory;
      const importer = new Repository(config);
      const { seeds } = await importer.seed();
      expect(seeds[0].new.alt).toEqual({ und: alt });
      for (const { id } of [current, previous]) {
        guest.add(id);
        const response = await read("/" + id, "GET", false);
        expect(response.status).toBe(200);
        expect((await response.json()).data.alt).toEqual({ und: alt });
      }
    });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

it.each(["protected", "publication-protected", "default"])(
  "returns presentation metadata only for a granted %s upload",
  async (variant) => {
    await withFiles(async ({ member, repository, read }) => {
      const file = fileRecord();
      const other = fileRecord();
      await repository.db.insert(Table).values(
        [file, other].map((row) => ({
          ...row,
          privateDigest: "checksum",
          file: `private:${row.id}`,
          legacyOriginId: randomUUID(),
          variant,
        })),
      );
      member.add(file.id);

      const response = await read("/" + file.id);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: {
          id: file.id,
          variant,
          adminTitle: file.adminTitle,
          mimeType: file.mimeType,
          createdAt: file.createdAt.toISOString(),
          updatedAt: file.updatedAt.toISOString(),
        },
      });
      expect((await read("/" + other.id)).status).toBe(404);
      expect((await read("/" + file.id, "GET", false)).status).toBe(404);
      expect((await read("/" + file.id + "/content")).status).toBe(404);
      expect((await read("/" + randomUUID())).status).toBe(404);
      member.clear();
      expect((await read("/" + file.id)).status).toBe(404);
    });
  },
);

it("keeps private bytes and metadata hidden until restoration even with a valid grant", async () => {
  const prior = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  const root = await fs.mkdtemp(path.join(tmpdir(), "sps-private-transfer-"));
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = path.join(root, "origin");
  try {
    await withFiles(async ({ member, repository, read }) => {
      const service = new Service(repository);
      const storage = service.privateContent;
      const file = fileRecord();
      const legacyOriginId = randomUUID();
      const bytes = Buffer.from("private file bytes");
      const privateDigest = createHash("sha256").update(bytes).digest("hex");
      await new PrivateDirectory().write(file.id, bytes, privateDigest);
      const baseline = await storage.count();
      await repository.db.insert(Table).values({
        ...file,
        mimeType: "text/plain",
        file: `private:${file.id}`,
        privateDigest,
        size: bytes.length,
        legacyOriginId,
      });
      member.add(file.id);
      expect((await read("/" + file.id)).status).toBe(200);
      expect(await storage.count()).toBe(baseline + 1);
      const remove = async () => {
        const deleted = await service.delete({ id: file.id });
        expect(deleted?.deletedAt).toBeInstanceOf(Date);
        return { id: file.id, deletedAt: deleted!.deletedAt!.toISOString() };
      };
      const archived = await remove();
      const trash = await read("/trash/" + file.id);
      expect(trash.status).toBe(200);
      const data = (await trash.json()).data;
      expect(data).toMatchObject(archived);
      expect(data).not.toHaveProperty("privateDigest");
      expect(data).not.toHaveProperty("legacyOriginId");
      expect(data.file).toBe("");
      expect((await read("/trash/" + file.id, "GET", false)).status).toBe(403);
      const directory = new PrivateDirectory();
      expect(
        await directory.read(file.id, privateDigest, bytes.length),
      ).toEqual(bytes);
      const open = jest.spyOn(PrivateDirectory.prototype, "open");
      expect((await read("/" + file.id)).status).toBe(404);
      expect(await storage.count()).toBe(baseline);
      expect(await storage.metadataByIds([file.id])).toEqual([]);
      expect(await storage.findByLegacyOrigin(legacyOriginId)).toBeNull();
      for (const init of [
        { method: "HEAD" },
        { method: "GET", headers: { Range: "bytes=0-4" } },
      ]) {
        const request = new Request("https://example.test/attachment", init);
        expect((await storage.response({ id: file.id, request })).status).toBe(
          404,
        );
      }
      expect(open).not.toHaveBeenCalled();
      await directory.remove(file.id);
      await expect(service.restore(archived)).rejects.toThrow();
      expect((await read("/" + file.id)).status).toBe(404);
      await directory.write(file.id, bytes, privateDigest);
      await service.restore(archived);
      expect((await read("/" + file.id)).status).toBe(200);
      expect(await storage.count()).toBe(baseline + 1);
      expect((await storage.findById({ id: file.id }))?.bytes).toEqual(bytes);
      expect((await read("/" + file.id, "GET", false)).status).toBe(404);
      expect((await read("/" + file.id + "/content")).status).toBe(404);
      const destroy = { ...(await remove()), confirm: true as const };
      await expect(
        withConsistencyTransaction(repository.db, async () => {
          await service.destroy(destroy);
          await expect(
            directory.read(file.id, privateDigest, bytes.length),
          ).rejects.toMatchObject({ code: "ENOENT" });
          throw new Error("Undo file removal");
        }),
      ).rejects.toThrow("Undo file removal");
      expect(
        await directory.read(file.id, privateDigest, bytes.length),
      ).toEqual(bytes);
      expect((await read("/trash/" + file.id)).status).toBe(200);
      await service.destroy(destroy);
      expect(await repository.db.$count(Table, eq(Table.id, file.id))).toBe(0);
      await expect(
        directory.read(file.id, privateDigest, bytes.length),
      ).rejects.toMatchObject({ code: "ENOENT" });
      member.clear();
      expect((await read("/" + file.id)).status).toBe(404);
    });
  } finally {
    if (prior === undefined) delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
    else process.env.FILE_STORAGE_PRIVATE_DIRECTORY = prior;
    await fs.rm(root, { force: true, recursive: true });
  }
});

it("limits listing to technical metadata and honors GET and HEAD revocation on the next request", async () => {
  await withSvg(async (file, location) =>
    withFiles(async ({ member, repository, read }) => {
      const other = fileRecord();
      const { id } = file;
      await repository.db.insert(Table).values([
        file,
        {
          ...other,
          privateDigest: "checksum",
          variant: "protected",
          file: `private:${other.id}`,
        },
      ]);
      const filters = encodeURIComponent(
        JSON.stringify([
          { column: "id", method: "inArray", value: [id, other.id] },
        ]),
      );
      const listed = await read(`/?filters[and]=${filters}`, "GET", false);
      expect(listed.status).toBe(200);
      expect(listed.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await listed.json()).toEqual({
        metadataOnly: true,
        data: [
          {
            id,
            slug: file.slug,
            createdAt: file.createdAt.toISOString(),
            updatedAt: file.updatedAt.toISOString(),
          },
        ],
      });
      // A denied request must not open the file, even if the HTTP response hides the bytes.
      const storage = jest.spyOn(fs, "readFile");
      async function denied(signedIn: boolean) {
        for (const [url, method] of [
          [`/${id}`, "GET"],
          [`/${id}/content`, "GET"],
          [`/${id}/content`, "HEAD"],
        ]) {
          const response = await read(url, method, signedIn);
          expect(response.status).toBe(404);
          expect(response.headers.get("Cache-Control")).toBe(
            "private, no-store",
          );
          const text = await response.text();
          expect(text).not.toContain(file.file);
          expect(text).not.toContain(svg);
        }
        expect(storage.mock.calls.some(([name]) => name === location)).toBe(
          false,
        );
      }
      member.add(id);
      await denied(false);
      const metadata = await read("/" + id);
      expect(metadata.status).toBe(200);
      expect(metadata.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await metadata.json()).toMatchObject({
        data: { id, file: file.file },
      });
      const allowed = await read(`/${id}/content`);
      expect(allowed.status).toBe(200);
      expect(allowed.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await allowed.text()).toBe(svg);
      const head = await read(`/${id}/content`, "HEAD");
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
      member.clear();
      storage.mockClear();
      await denied(true);
    }),
  );
});

it("requires a guest grant for the stored path and rejects revoked or orphaned assets", async () => {
  await withSvg(async (file, location) =>
    withFiles(async ({ member, guest, read, repository }) => {
      const other = fileRecord();
      await repository.db.insert(Table).values([file, other]);
      guest.add(other.id);
      member.add(file.id);
      const blob = await openAsBlob(location, { type: file.mimeType });
      Object.defineProperty(globalThis, "Bun", {
        value: {
          file: (name: string) =>
            Object.assign(blob, { exists: async () => name === location }),
        },
        configurable: true,
      });
      const url = "/public" + file.file;
      expect((await read(url)).status).toBe(404);
      guest.add(file.id);
      const visible = await read(url);
      expect(visible.status).toBe(200);
      expect(visible.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await visible.text()).toBe(svg);
      guest.clear();
      expect((await read(url, "HEAD")).status).toBe(404);
      guest.add(file.id);
      await repository.db.delete(Table).where(eq(Table.id, file.id));
      expect((await read(url)).status).toBe(404);
    }),
  );
});

it.each(["file-storage/static", "file-storage/dynamic"])(
  "revalidates images in %s and refuses an old ETag after revocation or loss of delivery",
  async (folder) => {
    const file = fileRecord();
    const name = `/${folder}/${file.id}.webp`;
    const url = "/public" + name;
    const location = path.join(process.cwd(), "apps/api", url);
    const image = await sharp(Buffer.from(svg)).webp().toBuffer();
    await fs.mkdir(path.dirname(location), { recursive: true });
    await fs.writeFile(location, image, { flag: "wx" });
    try {
      const actual = await fs.realpath(location);
      const blob = await openAsBlob(location, { type: "image/webp" });
      Object.defineProperty(globalThis, "Bun", {
        value: {
          file: (key: string) =>
            Object.assign(blob, {
              exists: async () => key === actual,
              lastModified: 1000,
            }),
        },
        configurable: true,
      });
      await withFiles(async ({ repository, guest, delivery, assetApp }) => {
        await repository.db.insert(Table).values({
          ...file,
          file: name,
          mimeType: "image/webp",
          extension: "webp",
          size: image.length,
        });
        guest.add(file.id);
        delivery.revision = 1;
        const first = await assetApp.request(url);
        expect(first.status).toBe(200);
        expect(first.headers.get("Cache-Control")).toBe(
          "public, max-age=0, must-revalidate",
        );
        const headers = { "If-None-Match": first.headers.get("ETag")! };
        const second = await assetApp.request(url, { headers });
        expect(second.status).toBe(304);
        expect(await second.text()).toBe("");
        await repository.db
          .update(Table)
          .set({ deletedAt: new Date() })
          .where(eq(Table.id, file.id));
        delivery.revision = 2;
        expect((await assetApp.request(url, { headers })).status).toBe(404);
        expect(
          (await assetApp.request(url, { headers, method: "HEAD" })).status,
        ).toBe(404);
        await repository.db
          .update(Table)
          .set({ deletedAt: null })
          .where(eq(Table.id, file.id));
        delivery.revision = 3;
        expect((await assetApp.request(url)).status).toBe(200);
        guest.clear();
        delivery.revision = undefined;
        expect((await assetApp.request(url, { headers })).status).toBe(404);
        delivery.revision = 4;
        expect(
          (await assetApp.request(url, { headers, method: "HEAD" })).status,
        ).toBe(404);
      });
    } finally {
      await fs.rm(location, { force: true });
    }
  },
);

it("serves an inline publication image at its preallocated URL until its grant is revoked", async () => {
  const file = fileRecord();
  const url = publicPublicationImagePath(file.id);
  const location = path.join(process.cwd(), "apps/api", url);
  const image = await sharp(Buffer.from(svg)).webp().toBuffer();
  await fs.mkdir(path.dirname(location), { recursive: true });
  await fs.writeFile(location, image, { flag: "wx" });
  try {
    const actual = await fs.realpath(location);
    const blob = await openAsBlob(location, { type: "image/webp" });
    Object.defineProperty(globalThis, "Bun", {
      value: {
        file: (name: string) =>
          Object.assign(blob, { exists: async () => name === actual }),
      },
      configurable: true,
    });
    await withFiles(async ({ repository, read, guest, service }) => {
      expect((await read(url)).status).toBe(404);
      const inserted = await repository.insertPublicationMedia({
        ...file,
        file: url.slice("/public".length),
        variant: "publication-inline-image",
        mimeType: "image/webp",
        extension: "webp",
        size: image.length,
      });
      expect(inserted.id).toBe(file.id);
      expect((await read(url, "GET", false)).status).toBe(404);
      guest.add(file.id);
      const visible = await read(url, "GET", false);
      expect(visible.status).toBe(200);
      expect(Buffer.from(await visible.arrayBuffer())).toEqual(image);
      let published = false;
      service.configurePublicationImageScope({
        condition() {
          return sql`${published}`;
        },
        track: async () => {},
      });
      expect((await read(url, "GET", false)).status).toBe(404);
      expect((await read("/" + file.id)).status).toBe(404);
      published = true;
      const hidden = await service.delete({ id: file.id });
      expect((await read(url, "HEAD", false)).status).toBe(404);
      expect(await fs.readFile(location)).toEqual(image);
      await service.restore({
        id: file.id,
        deletedAt: hidden.deletedAt!.toISOString(),
      });
      expect((await read(url, "GET", false)).status).toBe(200);
      guest.clear();
      expect((await read(url)).status).toBe(404);
      const removed = await service.delete({ id: file.id });
      await service.destroy({
        id: file.id,
        deletedAt: removed.deletedAt!.toISOString(),
        confirm: true,
      });
      await expect(fs.stat(location)).rejects.toMatchObject({ code: "ENOENT" });
      expect(
        await repository.db
          .select({ id: Table.id })
          .from(Table)
          .where(eq(Table.id, file.id)),
      ).toEqual([]);
    });
  } finally {
    await fs.rm(location, { force: true });
  }
});

it("rejects a protected File that would be remapped to a different local UUID", async () => {
  await withFiles(async ({ repository }) => {
    const local = fileRecord();
    const imported = randomUUID();
    await repository.db.insert(Table).values({
      ...local,
      privateDigest: "checksum",
      file: "private:" + local.id,
    });
    await expect(
      repository.requireSeedIdentity({
        id: imported,
        slug: local.slug,
        file: "private:" + imported,
      }),
    ).rejects.toThrow("identities disagree");
  });
});
