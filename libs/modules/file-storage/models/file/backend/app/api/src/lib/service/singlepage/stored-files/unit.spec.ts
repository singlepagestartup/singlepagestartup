/**
 * BDD Suite: File restoration and cleanup.
 * Given a hidden File, when an operator tries to restore or remove its bytes,
 * then the original object must be present and other objects stay untouched.
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { PrivateDirectory, Provider } from "@sps/providers-file-storage";
import { StoredFiles } from "../../startup/stored-files";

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
const service = new StoredFiles(
  { repository: { referencesPublicObject: async () => false } } as never,
  { storedObject: () => undefined } as never,
);
let root: string;
let publicObject: string;
let privateObject: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(tmpdir(), "sps-transfer-"));
  jest.spyOn(process, "cwd").mockReturnValue(root);
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = path.join(root, "private");
  privateObject = path.join(root, "private", id);
  await new PrivateDirectory().write(id, bytes, privateDigest);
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

it("refuses a restore when the original object is missing or has the wrong identity", async () => {
  await service.verify(file);
  await service.verify(privateFile);
  await fs.unlink(publicObject);
  await expect(service.verify(file)).rejects.toThrow("Missing public File");
  await fs.writeFile(privateObject, "corrupt file");
  await expect(service.verify(privateFile)).rejects.toThrow();
  await expect(
    service.verify({ ...privateFile, id: randomUUID() }),
  ).rejects.toThrow();
});

it("refuses symlinks and traversal when resolving local objects", async () => {
  await fs.unlink(publicObject);
  await fs.symlink(privateObject, publicObject);
  await expect(service.verify(file)).rejects.toThrow(
    "Invalid public File link",
  );
  await expect(
    service.verify({
      ...file,
      file: "/file-storage/static/../../private/" + id,
    }),
  ).rejects.toThrow();
});

it("never fetches a user-provided external URL during restore", async () => {
  const read = jest.spyOn(Provider.prototype, "getFile");
  await service.verify({
    ...file,
    file: "https://example.invalid/external.txt",
  });
  expect(read).not.toHaveBeenCalled();
});

it("restores local bytes after rollback without deleting a concurrent replacement", async () => {
  await expect(
    withConsistencyDatabase({}, async () => {
      await service.removeLocal(file);
      await expect(fs.stat(publicObject)).rejects.toMatchObject({
        code: "ENOENT",
      });
      throw new Error("metadata conflict");
    }),
  ).rejects.toThrow("metadata conflict");
  expect(await fs.readFile(publicObject)).toEqual(bytes);
  await expect(
    withConsistencyDatabase({}, async () => {
      await service.removeLocal(file);
      await fs.writeFile(publicObject, "replacement");
      throw new Error("metadata conflict");
    }),
  ).rejects.toThrow();
  expect(await fs.readFile(publicObject, "utf8")).toEqual("replacement");
});
