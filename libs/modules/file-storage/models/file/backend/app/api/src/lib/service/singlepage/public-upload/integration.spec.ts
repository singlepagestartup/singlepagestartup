import { randomUUID } from "node:crypto";
import {
  configureRecordAccess,
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider, UploadRejected } from "@sps/providers-file-storage";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { createService } from "../../../bootstrap";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  FILE_STORAGE_PROVIDER: "local",
  FILE_STORAGE_FOLDER: "file-storage/static",
}));

function fileService() {
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      visibility: async () => () => undefined,
    },
    assembly,
  );
  return createService(assembly);
}

afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it.each(["configuration", "denied", "provider", "lost response"])(
  "resumes a keyed upload on another service only if storage did not write the file (%s)",
  async (kind) => {
    const rollback = new Error("Rollback upload fixtures");
    await expect(
      getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const first = fileService();
          const second = fileService();
          const upload = jest
            .spyOn(Provider.prototype, "uploadFile")
            .mockImplementation(
              async ({ file }) => "/file-storage/static/" + (file as File).name,
            );
          const input = {
            requestId: randomUUID(),
            metadata: {},
            upload: { name: "file", file: new File(["report"], "report.txt") },
          };
          if (kind === "configuration") {
            jest
              .spyOn(Provider.prototype, "connect")
              .mockRejectedValueOnce(new Error("Missing token"));
          } else if (kind === "denied") {
            upload.mockRejectedValueOnce(
              Object.assign(new Error("Access denied"), { code: "EACCES" }),
            );
          } else if (kind === "provider") {
            upload.mockRejectedValueOnce(
              new UploadRejected("Invalid credentials"),
            );
          } else {
            upload.mockRejectedValueOnce(new Error("Connection lost"));
          }
          await expect(first.createUpload(input)).rejects.toThrow(
            /Missing token|Access denied|Invalid credentials|Connection lost/,
          );
          if (kind === "lost response") {
            await expect(second.createUpload(input)).rejects.toThrow(
              "still pending",
            );
            expect(upload).toHaveBeenCalledTimes(1);
          } else {
            const file = await second.createUpload(input);
            expect(file?.id).toBeTruthy();
            expect((await first.createUpload(input))?.id).toBe(file?.id);
            expect(upload).toHaveBeenCalledTimes(
              kind === "configuration" ? 1 : 2,
            );
          }
          throw rollback;
        }),
      ),
    ).rejects.toBe(rollback);
  },
);

it("keeps a completed file when a second find-or-create saw the upload in progress", async () => {
  const rollback = new Error("Rollback concurrent upload fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const first = fileService();
        const second = fileService();
        const upload = jest
          .spyOn(Provider.prototype, "uploadFile")
          .mockImplementation(
            async ({ file }) => "/file-storage/static/" + (file as File).name,
          );
        const input = {
          metadata: { slug: randomUUID() },
          upload: { name: "file", file: new File(["report"], "report.txt") },
        };
        const saved = await first.findOrCreateUpload(input);
        // Both lookups started before the first writer committed. Reservation then
        // sees the completed receipt in the database.
        jest.spyOn(second, "publicMetadata").mockResolvedValueOnce([]);
        const queue = second.modules.broadcast.channel.queue;
        const states = queue.states.bind(queue);
        jest
          .spyOn(queue, "states")
          .mockImplementationOnce(async (channelId, keys) => {
            const [row] = await states(channelId, keys);
            const payload = JSON.parse(row.payload);
            delete payload.fileId;
            return [
              { ...row, finishedAt: null, payload: JSON.stringify(payload) },
            ];
          });
        const repeated = await second.findOrCreateUpload(input);
        expect(repeated.entity.id).toBe(saved.entity.id);
        expect(upload).toHaveBeenCalledTimes(1);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
