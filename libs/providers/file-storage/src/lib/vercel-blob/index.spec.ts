/**
 * BDD Suite: reading and retiring reports in Vercel Blob.
 * Given: a store lists reports and their backups. A listed file may disappear.
 * When: a caller downloads a report by name or retires it by its saved URL.
 * Then: the caller gets the exact content, null for a missing file or an error
 *       if the store is unavailable. A stale URL leaves the current report intact.
 */
import { Provider } from "@sps/providers-file-storage";

function listedFiles() {
  return new Map([
    ["files/report.txt.bak", { status: 200, body: "backup" }],
    ["files/report.txt", { status: 200, body: "current report" }],
    ["files/previous.txt.bak", { status: 200, body: "old backup" }],
    ["deleted/report.txt", { status: 404, body: "not found" }],
    ["unavailable/report.txt", { status: 503, body: "service unavailable" }],
  ]);
}

let mockFiles: ReturnType<typeof listedFiles>;

jest.mock("@vercel/blob", () => ({
  async list({ prefix = "" } = {}) {
    const blobs = [...mockFiles.keys()]
      .filter((name) => name.startsWith(prefix))
      .map((pathname) => ({
        pathname,
        url: "https://store.example.test/" + pathname,
        downloadUrl: "https://store.example.test/" + pathname + "?download=1",
      }));
    return { blobs, hasMore: false };
  },
  async del(url: string) {
    mockFiles.delete(new URL(url).pathname.slice(1));
  },
}));

const storage = new Provider({ type: "vercel-blob", folder: "files" });

beforeEach(() => {
  mockFiles = listedFiles();
  jest.spyOn(globalThis, "fetch").mockImplementation(async (request) => {
    const url = new URL(request instanceof Request ? request.url : request);
    const file = mockFiles.get(url.pathname.slice(1));
    return new Response(file?.body, { status: file?.status ?? 404 });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function readText(name: string) {
  const file = await storage.getFile({ name });
  return file instanceof Blob ? file.text() : file?.toString();
}

it("retrieves the requested report even when its backup appears first", async () => {
  await expect(readText("report.txt")).resolves.toBe("current report");
});

it("returns null when the folder contains only a backup of the requested report", async () => {
  await expect(storage.getFile({ name: "previous.txt" })).resolves.toBeNull();
});

it("returns null if the listed report has disappeared by download time", async () => {
  const removed = new Provider({ type: "vercel-blob", folder: "deleted" });
  await expect(removed.getFile({ name: "report.txt" })).resolves.toBeNull();
});

it("rejects a download when the store responds with HTTP 503", async () => {
  const offline = new Provider({ type: "vercel-blob", folder: "unavailable" });
  await expect(offline.getFile({ name: "report.txt" })).rejects.toThrow();
});

it("deletes the report only when the supplied URL matches and keeps its backup", async () => {
  const name = "report.txt";
  await storage.deleteFile({
    name,
    expectedUrl: "https://retired.example.test/files/report.txt",
  });
  await expect(readText(name)).resolves.toBe("current report");

  await storage.deleteFile({
    name,
    expectedUrl: "https://store.example.test/files/report.txt",
  });
  await expect(storage.getFile({ name })).resolves.toBeNull();
  await expect(readText("report.txt.bak")).resolves.toBe("backup");
});
