/**
 * BDD Suite: local attachment storage.
 * Given: stores in separate folders can reserve the same file name.
 * When: a caller uploads, retries, reads and deletes an attachment.
 * Then: the upload path and name yield the original bytes until deletion.
 *       A name in one folder cannot expose files from another folder.
 */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Provider } from "@sps/providers-file-storage";

const cwd = process.cwd();
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "sps-local-upload-"));
  process.chdir(root);
});

afterEach(async () => {
  process.chdir(cwd);
  await rm(root, { recursive: true, force: true });
});

it("keeps the original bytes after a name collision until the caller deletes the file", async () => {
  const storage = new Provider({ type: "local", folder: "test/" });
  const original = Uint8Array.of(0, 0xff, 0x80, 65);
  const options = { fileName: "uploaded" };
  const name = "uploaded.bin";
  await expect(storage.getFile({ name })).resolves.toBeNull();

  const url = await storage.uploadFile({
    file: new File([original], "source.bin"),
    options,
  });
  expect(url).toBe("/test/uploaded.bin");

  const publicFile = join(root, "public", url);
  await expect(readFile(publicFile)).resolves.toEqual(Buffer.from(original));
  await expect(
    storage.uploadFile({
      file: new File(["replacement"], "other.bin"),
      options,
    }),
  ).rejects.toMatchObject({ code: "EEXIST" });

  await expect(storage.getFile({ name })).resolves.toEqual(
    Buffer.from(original),
  );
  await storage.deleteFile({ name });
  await expect(storage.getFile({ name })).resolves.toBeNull();
  await expect(readFile(publicFile)).rejects.toMatchObject({ code: "ENOENT" });
});

it("keeps same-named uploads in separate folders independent", async () => {
  const store = new Provider({ type: "local", folder: "files" });
  const other = new Provider({ type: "local", folder: "files-other" });
  const options = { fileName: "report" };
  const name = "report.txt";
  await store.uploadFile({ file: new File(["one"], name), options });
  await other.uploadFile({ file: new File(["two"], name), options });

  await expect(store.getFile({ name })).resolves.toEqual(Buffer.from("one"));
  await expect(
    store.getFile({ name: "../files-other/report.txt" }),
  ).resolves.toBeNull();

  await store.deleteFile({ name });
  await expect(store.getFile({ name })).resolves.toBeNull();
  await expect(other.getFile({ name })).resolves.toEqual(Buffer.from("two"));
});
