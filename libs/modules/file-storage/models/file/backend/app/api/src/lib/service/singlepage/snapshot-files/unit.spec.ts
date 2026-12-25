/**
 * BDD Suite: File snapshot transfer
 * Given stored objects, including deleted public and private records
 * When a protected snapshot is imported or an import rolls back
 * Then the target retains verified bytes and never overwrites an unrelated object.
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { PrivateDirectory, Provider } from "@sps/providers-file-storage";
import { PublicUpload } from "../public-upload";
import { Service } from "../../index";

const previous = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
const bytes = Buffer.from("the original material");
const privateDigest = createHash("sha256").update(bytes).digest("hex");
const id = randomUUID();
const privateFile = {
  id,
  file: "private:" + id,
  size: bytes.length,
  privateDigest,
  deletedAt: new Date(),
};
const file = {
  id: randomUUID(),
  file: "/file-storage/static/" + randomUUID() + ".txt",
  deletedAt: new Date(),
};
const service = new Service({
  requireSnapshotIdentity: async () => {},
  withPublicObjectLock: (_key: string, operation: () => Promise<void>) =>
    operation(),
} as never);
let root: string;
let directory: string;
let publicObject: string;
let privateObject: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(tmpdir(), "sps-transfer-"));
  jest.spyOn(process, "cwd").mockReturnValue(root);
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = path.join(root, "private");
  privateObject = path.join(root, "private", id);
  await new PrivateDirectory().write(id, bytes, privateDigest);
  directory = path.join(root, "snapshot");
  publicObject = path.join(root, "public", file.file);
  await fs.mkdir(path.dirname(publicObject), { recursive: true });
  await fs.writeFile(publicObject, bytes, { flag: "wx" });
});

afterEach(async () => {
  jest.restoreAllMocks();
  if (previous === undefined) delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  else process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previous;
  await fs.rm(root, { force: true, recursive: true });
});

function transfer(records: Record<string, unknown>[]) {
  return withConsistencyDatabase({}, () =>
    service.importSnapshotFiles(directory, records),
  );
}

it("restores both deleted files and allows an identical retry", async () => {
  const records = [file, privateFile];
  await service.exportSnapshotFiles(directory, records);
  await fs.unlink(publicObject);
  await fs.unlink(privateObject);
  await transfer(records);
  await transfer(records);
  expect(await fs.readFile(publicObject)).toEqual(bytes);
  expect(
    await new PrivateDirectory().read(id, privateDigest, bytes.length),
  ).toEqual(bytes);
});

it.each(["public", "private"])(
  "refuses different %s bytes and rolls back earlier writes",
  async (kind) => {
    const [existing, missing, first, second] =
      kind === "public"
        ? ([publicObject, privateObject, privateFile, file] as const)
        : ([privateObject, publicObject, file, privateFile] as const);
    const records = [first, second];
    await service.exportSnapshotFiles(directory, records);
    await fs.unlink(missing);
    const local = Buffer.alloc(bytes.length, 0x78);
    await fs.writeFile(existing, local);
    await expect(transfer(records)).rejects.toThrow("Conflict error");
    await expect(fs.stat(missing)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await fs.readFile(existing)).toEqual(local);
  },
);

it("undoes only new objects when the subsequent metadata write fails", async () => {
  const records = [file, privateFile];
  await service.exportSnapshotFiles(directory, records);
  await fs.unlink(privateObject);
  await expect(
    withConsistencyDatabase({}, async () => {
      await service.importSnapshotFiles(directory, records);
      throw new Error("metadata conflict");
    }),
  ).rejects.toThrow("metadata conflict");
  await expect(fs.stat(privateObject)).rejects.toMatchObject({
    code: "ENOENT",
  });
  expect(await fs.readFile(publicObject)).toEqual(bytes);
});

it("rejects a corrupt private object, symlinks, path traversal and mismatched private IDs", async () => {
  await service.exportSnapshotFiles(directory, [file, privateFile]);
  const object = path.join(directory, id + ".bin");
  await fs.writeFile(object, Buffer.alloc(bytes.length));
  await expect(transfer([privateFile])).rejects.toThrow("checksum");
  await fs.unlink(object);
  await fs.symlink(privateObject, object);
  await expect(transfer([privateFile])).rejects.toThrow();
  await expect(
    transfer([{ ...file, file: "/file-storage/static/../../private/" + id }]),
  ).rejects.toThrow("Invalid public File");
  await expect(
    transfer([{ ...privateFile, id: randomUUID() }]),
  ).rejects.toThrow("Inconsistent private File");
  await expect(
    service.exportSnapshotFiles(path.join(root, "public"), [privateFile]),
  ).rejects.toThrow("private directory");
});

it("keeps an externally hosted URL as a reference without fetching its content", async () => {
  const remote = { ...file, file: "https://cdn.example.test/document.txt" };
  const read = jest.spyOn(service, "readBytes").mockResolvedValue(bytes);
  await service.exportSnapshotFiles(directory, [remote]);
  await transfer([remote]);
  expect(read).not.toHaveBeenCalled();
  expect(await fs.readdir(directory)).toEqual([]);
});

it("keeps a later writer's replacement and in-place edit when metadata rolls back", async () => {
  const records = [file, privateFile];
  await service.exportSnapshotFiles(directory, records);
  await fs.unlink(publicObject);
  await fs.unlink(privateObject);
  const later = Buffer.from("independent content");
  await expect(
    withConsistencyDatabase({}, async () => {
      await service.importSnapshotFiles(directory, records);
      const replacement = privateObject + ".new";
      await fs.writeFile(replacement, later, { flag: "wx" });
      await fs.rename(replacement, privateObject);
      await fs.writeFile(publicObject, later);
      throw new Error("metadata conflict");
    }),
  ).rejects.toThrow("metadata conflict");
  expect(await fs.readFile(privateObject)).toEqual(later);
  expect(await fs.readFile(publicObject)).toEqual(later);
});

it("does not claim a private object published by a concurrent import", async () => {
  await service.exportSnapshotFiles(directory, [privateFile]);
  await fs.unlink(privateObject);
  const write = PrivateDirectory.prototype.write;
  jest
    .spyOn(PrivateDirectory.prototype, "write")
    .mockImplementationOnce(async function (
      this: PrivateDirectory,
      id,
      bytes,
      digest,
      onCreate,
    ) {
      await write.call(this, id, bytes, digest);
      await write.call(this, id, bytes, digest, onCreate);
    });
  await expect(
    withConsistencyDatabase({}, async () => {
      await service.importSnapshotFiles(directory, [privateFile]);
      throw new Error("metadata conflict");
    }),
  ).rejects.toThrow("metadata conflict");
  expect(await fs.readFile(privateObject)).toEqual(bytes);
});

it.each([false, true])(
  "rolls back a managed upload only while its bytes still match (replaced: %s)",
  async (replaced) => {
    const object = {
      name: "file.txt",
      expectedUrl: "https://objects.example.test/file.txt",
    };
    const remote = { ...file, file: object.expectedUrl };
    jest.spyOn(PublicUpload.prototype, "storedObject").mockReturnValue(object);
    let stored: Buffer | null = bytes;
    jest
      .spyOn(Provider.prototype, "getFile")
      .mockImplementation(async () => stored);
    jest
      .spyOn(Provider.prototype, "uploadFile")
      .mockImplementation(async ({ file }) => {
        stored = Buffer.isBuffer(file)
          ? file
          : Buffer.from(await file.arrayBuffer());
        return object.expectedUrl;
      });
    jest
      .spyOn(Provider.prototype, "deleteFile")
      .mockImplementation(async () => {
        stored = null;
      });
    await service.exportSnapshotFiles(directory, [remote]);
    stored = null;
    const replacement = Buffer.from("new owner");
    await expect(
      withConsistencyDatabase({}, async () => {
        await service.importSnapshotFiles(directory, [remote]);
        expect(stored).toEqual(bytes);
        if (replaced) stored = replacement;
        throw new Error("metadata conflict");
      }),
    ).rejects.toThrow("metadata conflict");
    expect(stored).toEqual(replaced ? replacement : null);
  },
);
