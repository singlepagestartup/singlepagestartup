import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrivateDirectory } from "./index";

const previous = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "sps-private-storage-"));
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = path.join(
    directory,
    "protected",
  );
});

afterEach(async () => {
  if (previous === undefined) {
    delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  } else {
    process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previous;
  }
  await rm(directory, { recursive: true, force: true });
});

it("retries a durable write and detects a changed file", async () => {
  const store = new PrivateDirectory();
  const bytes = Buffer.from("private");
  const digest = createHash("sha256").update(bytes).digest("hex");
  const id = randomUUID();
  await store.write(id, bytes, digest);
  await store.write(id, bytes, digest);
  expect(await store.read(id, digest, bytes.length)).toEqual(bytes);
  await writeFile(
    path.join(directory, "protected", id),
    Buffer.from("changed"),
  );
  await expect(store.read(id, digest, bytes.length)).rejects.toThrow(
    "checksum",
  );
});

it("rejects public paths and a symlink that resolves into public storage", async () => {
  const store = new PrivateDirectory();
  const bytes = Buffer.from("private");
  const digest = createHash("sha256").update(bytes).digest("hex");
  const publicPath = path.join(directory, "public");
  await mkdir(publicPath);
  const alias = path.join(directory, "alias");
  await symlink(publicPath, alias);
  const id = randomUUID();
  for (const candidate of [publicPath, alias]) {
    process.env.FILE_STORAGE_PRIVATE_DIRECTORY = candidate;
    await expect(store.write(id, bytes, digest)).rejects.toThrow("public");
  }
  await expect(readFile(path.join(publicPath, id))).rejects.toMatchObject({
    code: "ENOENT",
  });
});

it("verifies a multi-chunk file and reads a bounded range from it", async () => {
  const store = new PrivateDirectory();
  const bytes = Buffer.concat([
    Buffer.alloc(64 * 1024, 97),
    Buffer.from("tail"),
  ]);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const id = randomUUID();
  await store.write(id, bytes, digest);
  const opened = await store.open({
    id,
    size: bytes.length,
    digest,
    signal: new AbortController().signal,
  });
  const reader = opened.stream(0, bytes.length - 2).getReader();
  const first = await reader.read();
  const last = await reader.read();
  expect(first.value).toHaveLength(64 * 1024);
  expect(Buffer.from(last.value!)).toEqual(Buffer.from("tai"));
  await expect(reader.read()).resolves.toMatchObject({ done: true });

  await writeFile(
    path.join(directory, "protected", id),
    Buffer.alloc(bytes.length),
  );
  await expect(
    store.open({
      id,
      size: bytes.length,
      digest,
      signal: new AbortController().signal,
    }),
  ).rejects.toThrow("checksum");
});

it("errors an unread stream when the request aborts and supports reader cancellation", async () => {
  const store = new PrivateDirectory();
  const bytes = Buffer.from("private");
  const digest = createHash("sha256").update(bytes).digest("hex");
  const id = randomUUID();
  await store.write(id, bytes, digest);
  const cancellation = new AbortController();
  const opened = await store.open({
    id,
    size: bytes.length,
    digest,
    signal: cancellation.signal,
  });
  const reader = opened.stream(0, bytes.length - 1).getReader();
  const failure = new Error("request canceled");
  cancellation.abort(failure);
  await expect(reader.read()).rejects.toThrow(failure);

  const next = await store.open({
    id,
    size: bytes.length,
    digest,
    signal: new AbortController().signal,
  });
  const nextReader = next.stream(0, bytes.length - 1).getReader();
  await nextReader.cancel();
  await expect(nextReader.read()).resolves.toMatchObject({ done: true });
});
