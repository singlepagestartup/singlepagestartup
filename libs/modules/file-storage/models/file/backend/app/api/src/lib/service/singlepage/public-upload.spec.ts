jest.mock("@sps/providers-file-storage", () => ({
  Provider: jest.fn(),
  UploadRejected: class extends Error {},
}));
jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  logger: { error: jest.fn() },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  FILE_STORAGE_PROVIDER: "local",
  FILE_STORAGE_FOLDER: "file-storage/static",
}));

import { Provider } from "@sps/providers-file-storage";
import { createHash, randomUUID } from "node:crypto";
import { PublicUpload } from "./public-upload";

const folder = "/file-storage/static";
const cleanupChannel = "file-storage-object-cleanup";
const storage = JSON.stringify(["local", "file-storage/static", null]);

function fixture() {
  const jobs = new Map<string, { payload: string; receipt: string | null }>();
  const queue = {
    publish: jest.fn(async ({ key, payload, previous }) => {
      if (jobs.has(key)) {
        return false;
      }
      jobs.set(key, { payload, receipt: previous?.receipt ?? null });
      return true;
    }),
    states: jest.fn(async (_id, keys: string[]) =>
      keys.flatMap((key) => {
        const state = jobs.get(key);
        return state ? [state] : [];
      }),
    ),
    renew: jest.fn().mockResolvedValue(true),
    release: jest.fn().mockResolvedValue(true),
    acknowledge: jest.fn(async ({ key, receipt }, payload: string) => {
      jobs.set(key, { payload, receipt });
      return true;
    }),
    start: jest.fn().mockResolvedValue(true),
    reserve: jest.fn().mockResolvedValue([]),
    removeCompleted: jest.fn(),
  };
  const connect = jest.fn().mockResolvedValue(undefined);
  const uploadFile = jest.fn(async ({ file }) => `${folder}/${file.name}`);
  const deleteFile = jest.fn().mockResolvedValue(undefined);
  jest
    .mocked(Provider)
    .mockImplementation(() => ({ connect, uploadFile, deleteFile }) as never);
  const files = new Map<string, { id: string; file: string; slug?: string }>();
  const file = {
    isProtectedPublicReceipt: jest.fn().mockResolvedValue(false),
    repository: {
      withPublicObjectLock: async (
        _name: string,
        operation: () => Promise<unknown>,
      ) => operation(),
      referencesPublicObject: jest.fn().mockResolvedValue(false),
    },
    modules: {
      broadcast: {
        channel: {
          find: jest.fn(async ({ params }) => [
            { id: params.filters.and[0].value },
          ]),
          queue,
        },
      },
    },
    create: jest.fn(async ({ data }) => {
      const record = { id: randomUUID(), ...data };
      files.set(record.id, record);
      return record;
    }),
    findById: jest.fn(async ({ id }) => files.get(id)),
    find: jest.fn(async ({ params }) =>
      [...files.values()].filter(
        ({ slug }) => slug === params.filters.and[0].value,
      ),
    ),
  };
  return {
    file,
    uploadFile,
    deleteFile,
    queue,
    jobs,
    upload: new PublicUpload(file as never),
  };
}

it("stages the upload before writing bytes and reuses the saved File for the same key", async () => {
  const f = fixture();
  const upload = {
    name: "file",
    file: new File(["body"], "report.txt", { type: "text/plain" }),
  };
  const input = { upload, requestId: "confirmed-report" };

  const created = await f.upload.create(input);
  await expect(f.upload.create(input)).resolves.toEqual(created);
  await expect(
    f.upload.create({
      ...input,
      upload: {
        ...upload,
        file: new File(["different body"], "report.txt", {
          type: "text/plain",
        }),
      },
    }),
  ).rejects.toThrow("belongs to a different file");

  expect(f.uploadFile).toHaveBeenCalledTimes(1);
  expect(f.file.create).toHaveBeenCalledTimes(1);
  expect(f.file.findById).toHaveBeenCalledWith({ id: created.id });
  expect(f.queue.publish.mock.invocationCallOrder[0]).toBeLessThan(
    f.uploadFile.mock.invocationCallOrder[0],
  );
  expect(f.queue.acknowledge.mock.invocationCallOrder[0]).toBeGreaterThan(
    f.file.create.mock.invocationCallOrder[0],
  );
});

it("creates a different File when another upload exists under the old public slug for its key", async () => {
  const f = fixture();
  const input = {
    upload: { name: "file", file: new File(["body"], "report.txt") },
    requestId: "confirmed-report",
  };
  const other = await f.file.create({
    data: {
      slug: `public-upload-${createHash("sha256").update(input.requestId).digest("hex")}`,
      file: "/static/other.txt",
    },
  });

  const actual = await f.upload.create(input);
  expect(actual.id).not.toBe(other.id);
  await expect(f.upload.create(input)).resolves.toEqual(actual);
  expect(f.file.findById).toHaveBeenCalledWith({ id: actual.id });
  expect(f.file.find).not.toHaveBeenCalled();
});

it("creates a fresh cleanup reservation after the failed worker's lease expires", async () => {
  const f = fixture();
  const delivery = {
    channelId: cleanupChannel,
    key: "remove:report.pdf",
    payload: JSON.stringify({ name: "report.pdf", storage }),
  };
  let now = 0;
  let expiresAt = 0;
  let receipt = 0;
  f.queue.reserve.mockImplementation(async ({ channelId, leaseSeconds }) => {
    if (channelId !== cleanupChannel || now < expiresAt) {
      return [];
    }
    expiresAt = now + leaseSeconds * 1000;
    receipt += 1;
    return [{ ...delivery, receipt: `worker-${receipt}` }];
  });
  f.deleteFile.mockRejectedValueOnce(new Error("unavailable"));

  await f.upload.drain();
  expect(f.queue.acknowledge).not.toHaveBeenCalled();

  now = expiresAt - 1;
  await f.upload.drain();
  expect(f.deleteFile).toHaveBeenCalledTimes(1);
  now = expiresAt;
  await f.upload.drain();
  expect(f.deleteFile).toHaveBeenCalledTimes(2);
  expect(f.queue.acknowledge).toHaveBeenCalledWith(
    { ...delivery, receipt: "worker-2" },
    delivery.payload,
  );
});

it("keeps referenced bytes and rejects nested or foreign storage paths as cleanup targets", async () => {
  const f = fixture();
  await expect(
    f.upload.scheduleCleanup(`${folder}/nested/report.pdf`),
  ).resolves.toBeUndefined();
  await expect(
    f.upload.scheduleCleanup(`https://unrelated.test${folder}/report.pdf`),
  ).resolves.toBeUndefined();
  expect(f.queue.publish).not.toHaveBeenCalled();

  const referenced = {
    channelId: cleanupChannel,
    key: "existing",
    receipt: "worker",
    payload: JSON.stringify({ name: "report.pdf", storage }),
  };
  f.queue.reserve.mockResolvedValueOnce([referenced]);
  f.file.repository.referencesPublicObject.mockResolvedValueOnce(true);
  await f.upload.drain();
  expect(f.deleteFile).not.toHaveBeenCalled();
  expect(f.queue.acknowledge).toHaveBeenCalledWith(
    referenced,
    referenced.payload,
  );
});

it("never binds a caller-supplied path when the multipart file is sent under a different field", async () => {
  const f = fixture();
  await expect(
    f.upload.create({
      upload: { name: "picture", file: new File(["body"], "report.txt") },
      metadata: { file: `${folder}/earlier-file.pdf`, slug: "renewed" },
    }),
  ).rejects.toThrow("must use the file field");
  expect(f.uploadFile).not.toHaveBeenCalled();
  expect(f.file.create).not.toHaveBeenCalled();
});

it("finishes an upload reservation without scheduling deletion when its path is already occupied", async () => {
  const f = fixture();
  f.uploadFile.mockRejectedValueOnce(
    Object.assign(new Error("already exists"), { code: "EEXIST" }),
  );
  await expect(
    f.upload.create({
      upload: { name: "file", file: new File(["body"], "report.txt") },
    }),
  ).rejects.toThrow("reserved storage path is already occupied");
  expect(f.queue.acknowledge).toHaveBeenCalledTimes(1);
  expect(f.queue.release).not.toHaveBeenCalled();
  expect(f.file.create).not.toHaveBeenCalled();
  expect(f.deleteFile).not.toHaveBeenCalled();
});

it("keeps the first replacement when another upload finishes against the same prior version", async () => {
  const f = fixture();
  let releaseFirst!: () => void;
  let startedFirst!: () => void;
  const available = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const started = new Promise<void>((resolve) => {
    startedFirst = resolve;
  });
  f.uploadFile.mockImplementationOnce(async ({ file }) => {
    startedFirst();
    await available;
    return `${folder}/${file.name}`;
  });
  let record = { id: "file", file: "/static/previous.txt" };
  Object.assign(f.file, {
    findById: jest.fn(async () => record),
    update: jest.fn(async ({ data }) => {
      record = { ...record, ...data };
      return record;
    }),
    withFileLock: async (_id: string, operation: () => Promise<unknown>) =>
      operation(),
  });
  const cleanup = jest
    .spyOn(f.upload, "scheduleCleanup")
    .mockResolvedValue(undefined);
  const input = (content: string) => ({
    upload: { name: "file", file: new File([content], "report.txt") },
  });

  const slow = f.upload.replace("file", input("slow upload"));
  await started;
  const saved = await f.upload.replace("file", input("fast upload"));
  releaseFirst();

  await expect(slow).rejects.toThrow("File version has changed");
  expect(record).toEqual(saved);
  expect(cleanup).toHaveBeenCalledWith("/static/previous.txt");
  expect(f.queue.release).toHaveBeenCalledTimes(1);
});
