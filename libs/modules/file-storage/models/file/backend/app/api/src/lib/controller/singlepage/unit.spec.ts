/**
 * BDD Suite: file upload routes.
 *
 * Given: the file model app composed with its real controller, a recording
 *        service, a storage provider double, FILE_STORAGE_MAX_UPLOAD_BYTES
 *        configured and DNS answering fetched hosts with a public address.
 * When: uploads arrive on the create, update and create-from-url routes.
 * Then: one file per request is stored, several files are refused with 400
 *       and bodies over the limit with 413, and a refused request uploads and
 *       writes nothing.
 */

let mockMaxUploadBytes = 4096;
const mockOperatorSecret = "configured-file-storage-operator";
const mockUploadFile = jest.fn();
const mockDeleteFile = jest.fn();

jest.mock(
  "../../../../../../../../../../../shared/backend/utils/src/lib/outbound-url/transport",
  () => ({
    requestOutboundUrl: jest.fn(async (target, init, signal) => ({
      response: await fetch(target.url, { ...init, signal }),
      close: async () => undefined,
    })),
  }),
);

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    get FILE_STORAGE_MAX_UPLOAD_BYTES() {
      return mockMaxUploadBytes;
    },
    get RBAC_SECRET_KEY() {
      return mockOperatorSecret;
    },
  };
});

jest.mock("@sps/providers-file-storage", () => {
  return {
    Provider: jest.fn().mockImplementation(() => {
      return { uploadFile: mockUploadFile, deleteFile: mockDeleteFile };
    }),
  };
});

jest.mock("file-type", () => {
  return { fileTypeFromBuffer: jest.fn(async () => undefined) };
});

jest.mock("node:dns/promises", () => {
  return {
    lookup: jest.fn(async () => [{ address: "93.184.215.14", family: 4 }]),
  };
});

import { HTTPException } from "hono/http-exception";
import { App } from "../../app";
import { Controller } from "..";
import { Handler as Create } from "../startup/create";

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>';
const uploadedFileUrl = "/file-storage/static/uploaded.svg";

const exceptionFilter = {
  catch: (error: any, c: any) => {
    return error instanceof HTTPException
      ? error.getResponse()
      : c.json({ error: "Internal server error" }, 500);
  },
} as any;

function createService() {
  return {
    create: jest.fn(async (props: { data: Record<string, unknown> }) => {
      return { id: "file-1", ...props.data };
    }),
    createUpload: jest.fn(async () => ({
      id: "created",
      file: uploadedFileUrl,
    })),
    replaceUpload: jest.fn(async (id: string) => ({
      id,
      file: uploadedFileUrl,
    })),
    createPrivateFile: jest.fn(async (file: File) => ({
      id: "private-file-1",
      name: file.name,
      size: file.size,
      mimeType: "application/octet-stream",
      variant: "protected",
      createdAt: "2026-01-01T00:00:00.000Z",
    })),
    update: jest.fn(
      async (props: { id: string; data: Record<string, unknown> }) => {
        return { id: props.id, ...props.data };
      },
    ),
    updatePublicMetadata: jest.fn(
      async (id: string, metadata: Record<string, unknown>) => ({
        id,
        ...metadata,
      }),
    ),
    findById: jest.fn(async () => {
      return { id: "file-1", file: "/file-storage/static/previous.svg" };
    }),
  };
}

async function createApp() {
  const service = createService();
  const app = new App(
    exceptionFilter,
    new Controller(service as any),
    {} as any,
  );

  await app.init();

  return { hono: app.hono, service };
}

function logo(name = "logo.svg") {
  return new File([svg], name, { type: "image/svg+xml" });
}

async function multipart(
  fields: [string, string | File][],
  options: { declareLength: boolean } = { declareLength: true },
) {
  const formData = new FormData();

  fields.forEach(([name, value]) => {
    formData.append(name, value);
  });

  const encoded = new Response(formData);
  const body = await encoded.arrayBuffer();
  const headers: Record<string, string> = {
    "content-type": encoded.headers.get("content-type") ?? "",
  };

  if (options.declareLength) {
    headers["content-length"] = String(body.byteLength);
  }

  return { body, headers };
}

function urlImport(url = "https://files.example.com/logo.svg") {
  return multipart([["data", JSON.stringify({ url, adminTitle: "Logo" })]]);
}

describe("file upload routes", () => {
  let fetchSpy: jest.SpyInstance | undefined;

  beforeEach(() => {
    mockMaxUploadBytes = 4096;
    mockUploadFile.mockReset().mockResolvedValue(uploadedFileUrl);
    mockDeleteFile.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
    fetchSpy = undefined;
  });

  it("uses the project upload handler through the public controller's ordinary create route", async () => {
    const inheritedExecute = Create.prototype.execute;
    const projectHandler = jest
      .spyOn(Create.prototype, "execute")
      .mockImplementation(function (this: Create, c, next) {
        c.header("X-Project-Upload", "enabled");
        return inheritedExecute.call(this, c, next);
      });

    try {
      const { hono, service } = await createApp();
      const request = await multipart([["file", logo()]]);
      const response = await hono.request("/", {
        method: "POST",
        ...request,
      });

      expect(response.status).toBe(201);
      expect(response.headers.get("X-Project-Upload")).toBe("enabled");
      expect(await response.json()).toEqual({
        data: { id: "created", file: uploadedFileUrl },
      });
      expect(service.createUpload).toHaveBeenCalledTimes(1);
    } finally {
      projectHandler.mockRestore();
    }
  });

  it("requires the operator header before accepting a new private file", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([["file", logo()]]);
    const rejected = await hono.request("/private", {
      method: "POST",
      ...request,
    });
    expect(rejected.status).toBe(401);
    expect(service.createPrivateFile).not.toHaveBeenCalled();

    const accepted = await hono.request("/private", {
      method: "POST",
      ...request,
      headers: { ...request.headers, "X-RBAC-SECRET-KEY": mockOperatorSecret },
    });
    expect(accepted.status).toBe(201);
    expect(accepted.headers.get("Cache-Control")).toBe("private, no-store");
    expect(service.createPrivateFile).toHaveBeenCalledTimes(1);
    expect(await accepted.json()).toEqual({
      data: {
        id: "private-file-1",
        name: "logo.svg",
        size: Buffer.byteLength(svg),
        mimeType: "application/octet-stream",
        variant: "protected",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    expect(mockUploadFile).not.toHaveBeenCalled();
  });

  it("does not write a public upload while updating a UUID hidden from the normal File repository", async () => {
    const { hono, service } = await createApp();
    service.replaceUpload.mockRejectedValueOnce(
      new Error("Not Found error. File not found"),
    );
    const request = await multipart([["file", logo()]]);
    const response = await hono.request("/private-file-id", {
      method: "PATCH",
      ...request,
    });
    expect(response.status).toBe(404);
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
  });

  it.each([
    { method: "POST", path: "/", textFirst: true },
    { method: "PATCH", path: "/file-1", textFirst: false },
  ])(
    "stores the one file in a repeated multipart field on $method",
    async ({ method, path, textFirst }) => {
      const { hono, service } = await createApp();
      const fields: [string, string | File][] = [
        ["file", ""],
        ["file", logo()],
      ];
      if (!textFirst) {
        fields.reverse();
      }
      fields.push(["data", JSON.stringify({ adminTitle: "Logo" })]);
      const request = await multipart(fields);
      const response = await hono.request(path, { method, ...request });

      expect(response.status).toBe(201);
      const upload = {
        upload: { name: "file", file: expect.any(File) },
        metadata: { adminTitle: "Logo" },
      };
      if (method === "POST") {
        expect(service.createUpload).toHaveBeenCalledWith(upload);
      } else {
        expect(service.replaceUpload).toHaveBeenCalledWith("file-1", upload);
      }
    },
  );

  /**
   * BDD Scenario
   * Given: a multipart request carries an upload and a caller-supplied request ID.
   * When: it is posted to the create route.
   * Then: the route hands the file to ordinary upload without granting access to keyed upload receipts.
   */
  it("does not promote a multipart request ID to an internal upload key", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([
      ["data", JSON.stringify({ adminTitle: "Logo", requestId: "known-key" })],
      ["file", logo()],
    ]);

    const response = await hono.request("/", { method: "POST", ...request });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { id: "created", file: uploadedFileUrl },
    });
    expect(service.createUpload).toHaveBeenCalledWith({
      upload: { name: "file", file: expect.any(File) },
      metadata: { adminTitle: "Logo", requestId: "known-key" },
    });
  });

  /**
   * BDD Scenario
   * Given: a create request carrying two files under different fields.
   * When: it is posted to the create route.
   * Then: it is refused with a 400 validation error and nothing is uploaded or created.
   */
  it("When: two file fields are sent Then: the request is refused and nothing is stored", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([
      ["data", JSON.stringify({ adminTitle: "Logo" })],
      ["file", logo()],
      ["image", logo("second.svg")],
    ]);

    const response = await hono.request("/", { method: "POST", ...request });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("Multiple files are not allowed");
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.createUpload).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a create request repeating the `file` field with two files.
   * When: it is posted to the create route.
   * Then: it is refused with a 400 validation error instead of keeping one of the files.
   */
  it("When: the file field is repeated Then: the request is refused and nothing is stored", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([
      ["file", logo()],
      ["file", logo("second.svg")],
    ]);

    const response = await hono.request("/", { method: "POST", ...request });

    expect(response.status).toBe(400);
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.createUpload).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: an update request carrying one replacement file.
   * When: it is sent to the update route of an existing record.
   * Then: the route hands the exact record and replacement file to File Storage.
   */
  it("When: one replacement file is uploaded Then: the record is updated", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([["file", logo()]]);

    const response = await hono.request("/file-1", {
      method: "PATCH",
      ...request,
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { id: "file-1", file: uploadedFileUrl },
    });
    expect(service.replaceUpload).toHaveBeenCalledWith("file-1", {
      upload: { name: "file", file: expect.any(File) },
      metadata: undefined,
    });
  });

  /**
   * BDD Scenario
   * Given: an update request carrying two files.
   * When: it is sent to the update route.
   * Then: it is refused with a 400 validation error and the record and stored files are untouched.
   */
  it("When: two files are sent to update Then: the request is refused and nothing changes", async () => {
    const { hono, service } = await createApp();
    const request = await multipart([
      ["file", logo()],
      ["image", logo("second.svg")],
    ]);

    const response = await hono.request("/file-1", {
      method: "PATCH",
      ...request,
    });

    expect(response.status).toBe(400);
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.replaceUpload).not.toHaveBeenCalled();
    expect(mockDeleteFile).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a create request whose declared length is over the upload limit.
   * When: it is posted to the create route.
   * Then: it is refused with 413 Payload Too Large and nothing is uploaded or created.
   */
  it("When: a declared upload is over the limit Then: the create route refuses it", async () => {
    mockMaxUploadBytes = 256;
    const { hono, service } = await createApp();
    const request = await multipart([
      ["file", new File(["x".repeat(512)], "large.txt")],
    ]);

    const response = await hono.request("/", { method: "POST", ...request });

    expect(response.status).toBe(413);
    expect(await response.text()).toContain(
      "Payload Too Large error. The upload limit is 256 bytes",
    );
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.createUpload).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a create request streamed without a declared length and larger than the limit.
   * When: the create handler reads it.
   * Then: it is refused with 413 Payload Too Large and nothing is uploaded or created.
   */
  it("When: an undeclared upload grows past the limit Then: the create route refuses it", async () => {
    mockMaxUploadBytes = 256;
    const { hono, service } = await createApp();
    const request = await multipart(
      [["file", new File(["x".repeat(512)], "large.txt")]],
      { declareLength: false },
    );

    const response = await hono.request("/", { method: "POST", ...request });

    expect(response.status).toBe(413);
    expect(await response.text()).toContain("Payload Too Large");
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.createUpload).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: an update request whose declared length is over the upload limit.
   * When: it is sent to the update route.
   * Then: it is refused with 413 Payload Too Large and the record is untouched.
   */
  it("When: a declared upload is over the limit Then: the update route refuses it", async () => {
    mockMaxUploadBytes = 256;
    const { hono, service } = await createApp();
    const request = await multipart([
      ["file", new File(["x".repeat(512)], "large.txt")],
    ]);

    const response = await hono.request("/file-1", {
      method: "PATCH",
      ...request,
    });

    expect(response.status).toBe(413);
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.replaceUpload).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a URL whose response declares a length over the upload limit.
   * When: create-from-url fetches it.
   * Then: it is refused with 413 Payload Too Large and nothing is uploaded or created.
   */
  it("When: a fetched file declares a length over the limit Then: create-from-url refuses it", async () => {
    mockMaxUploadBytes = 256;
    fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("x".repeat(512), {
        headers: { "content-length": "512" },
      }),
    );
    const { hono, service } = await createApp();

    const response = await hono.request("/create-from-url", {
      method: "POST",
      ...(await urlImport()),
    });

    expect(response.status).toBe(413);
    expect(await response.text()).toContain(
      "Payload Too Large error. The upload limit is 256 bytes",
    );
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a URL whose response streams 2000 bytes in 100-byte chunks without a declared length.
   * When: create-from-url fetches it under a 256-byte limit.
   * Then: it is refused with 413 Payload Too Large and nothing is uploaded or created; where reading
   *       stops is covered by the fetchOutboundUrl spec.
   */
  it("When: a fetched file streams past the limit Then: create-from-url refuses it", async () => {
    mockMaxUploadBytes = 256;
    fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            for (let chunk = 0; chunk < 20; chunk++) {
              controller.enqueue(new Uint8Array(100));
            }

            controller.close();
          },
        }),
      ),
    );
    const { hono, service } = await createApp();

    const response = await hono.request("/create-from-url", {
      method: "POST",
      ...(await urlImport()),
    });

    expect(response.status).toBe(413);
    expect(await response.text()).toContain(
      "Payload Too Large error. The upload limit is 256 bytes",
    );
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a URL whose response is an SVG within the upload limit.
   * When: create-from-url fetches it.
   * Then: the file is uploaded and one record is created with its size and SVG type.
   */
  it("When: a fetched file is within the limit Then: create-from-url stores it", async () => {
    fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(svg));
    const { hono, service } = await createApp();

    const response = await hono.request("/create-from-url", {
      method: "POST",
      ...(await urlImport()),
    });

    expect(response.status).toBe(201);
    expect(mockUploadFile).toHaveBeenCalledTimes(1);
    expect(service.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        file: uploadedFileUrl,
        size: svg.length,
        extension: "svg",
        mimeType: "image/svg+xml",
      }),
    });
  });
});
