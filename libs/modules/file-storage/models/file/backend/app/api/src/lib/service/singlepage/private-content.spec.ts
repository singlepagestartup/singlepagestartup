/**
 * BDD Suite: Private file delivery.
 * Given: a stored file with a known size and content type.
 * When: a caller requests metadata, the whole file or a byte range.
 * Then: the response respects the byte bounds and prevents unsafe inline display.
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrivateDirectory } from "@sps/providers-file-storage";
import type { Repository } from "../../repository";
import { PrivateContent } from "./private-content";

const previous = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
const bytes = Buffer.from("0123456789");
const id = randomUUID();
const privateDigest = createHash("sha256").update(bytes).digest("hex");
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "sps-private-content-"));
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = directory;
  await new PrivateDirectory().write(id, bytes, privateDigest);
});

afterEach(async () => {
  if (previous === undefined) {
    delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  } else {
    process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previous;
  }
  await rm(directory, { force: true, recursive: true });
});

function service(mimeType = "video/mp4", content = bytes) {
  const file = {
    id,
    privateDigest: createHash("sha256").update(content).digest("hex"),
    size: content.length,
    adminTitle: "Лекция.mp4",
    mimeType,
  };
  const where = jest.fn().mockResolvedValue([file]);
  const db = { select: () => ({ from: () => ({ where }) }) };
  return new PrivateContent({ db } as unknown as Repository);
}

it.each([
  ["bytes=0-2", 206, "bytes 0-2/10", "012"],
  ["bytes=8-", 206, "bytes 8-9/10", "89"],
  ["bytes=-2", 206, "bytes 8-9/10", "89"],
  ["bytes=9-60", 206, "bytes 9-9/10", "9"],
  ["bytes=10-", 416, "bytes */10", ""],
  ["bytes=0-1,8-9", 416, "bytes */10", ""],
] as const)(
  "responds to %s with a bounded body",
  async (range, status, contentRange, body) => {
    const response = await service().response({
      id,
      request: new Request("http://localhost/private", {
        headers: { Range: range },
      }),
    });
    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Range")).toBe(contentRange);
    expect(response.headers.get("Content-Length")).toBe(String(body.length));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe(body);
  },
);

it("serves an empty file and reports an unsatisfiable range for it", async () => {
  const empty = Buffer.alloc(0);
  await writeFile(path.join(directory, id), empty);
  const files = service("application/octet-stream", empty);
  const response = await files.response({
    id,
    request: new Request("http://localhost/private"),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Length")).toBe("0");
  expect(response.body).toBeNull();
  const range = await files.response({
    id,
    request: new Request("http://localhost/private", {
      headers: { Range: "bytes=0-" },
    }),
  });
  expect(range.status).toBe(416);
  expect(range.headers.get("Content-Range")).toBe("bytes */0");
});

it("stores detected attachment types and keeps untrusted active content opaque", async () => {
  let saved: Record<string, unknown> | undefined;
  const files = new PrivateContent({
    db: {
      insert: () => ({
        values: (record: Record<string, unknown>) => ({
          returning: async () => {
            saved = { ...record, createdAt: new Date() };
            return [saved];
          },
        }),
      }),
      select: () => ({ from: () => ({ where: async () => saved ? [saved] : [] }) }),
    },
  } as unknown as Repository);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=",
    "base64",
  );
  for (const { mimeType, ...upload } of [
    {
      name: "cover.unknown",
      bytes: png,
      variant: "chat-attachment",
      mimeType: "image/png",
    },
    {
      name: "example.png",
      bytes: Buffer.from("<!doctype html><script>window.name='example'</script>"),
      variant: "protected",
      mimeType: "application/octet-stream",
    },
  ]) {
    const file = await files.writeMedia(upload);
    expect(file.mimeType).toBe(mimeType);
    expect(saved).toMatchObject({
      id: file.id,
      file: `private:${file.id}`,
      mimeType,
      variant: upload.variant,
    });
    const response = await files.response({
      id: file.id,
      request: new Request("http://localhost/private"),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(mimeType);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(upload.bytes);
  }
});

it("falls back to the full file for If-Range and downloads unsafe types", async () => {
  const response = await service("text/html").response({
    id,
    request: new Request("http://localhost/private", {
      headers: { Range: "bytes=0-2", "If-Range": '"old"' },
    }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Range")).toBeNull();
  expect(response.headers.get("Content-Type")).toBe("application/octet-stream");
  expect(response.headers.get("Content-Disposition")).toBe(
    "attachment; filename*=UTF-8''%D0%9B%D0%B5%D0%BA%D1%86%D0%B8%D1%8F.mp4",
  );
  expect(response.headers.get("Content-Security-Policy")).toBe(
    "sandbox; default-src 'none'",
  );
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await response.text()).toBe(bytes.toString());
});

it("answers HEAD from the checked size and fails GET before returning changed bytes", async () => {
  await writeFile(path.join(directory, id), Buffer.alloc(bytes.length));
  const metadata = await service().response({
    id,
    request: new Request("http://localhost/private", {
      method: "HEAD",
      headers: { Range: "bytes=0-1" },
    }),
  });
  expect(metadata.status).toBe(200);
  expect(metadata.headers.get("Content-Length")).toBe(String(bytes.length));
  expect(metadata.body).toBeNull();

  const content = await service().response({
    id,
    request: new Request("http://localhost/private"),
  });
  expect(content.status).toBe(500);
  expect(content.headers.get("Cache-Control")).toBe("private, no-store");
  expect(content.body).toBeNull();
});
