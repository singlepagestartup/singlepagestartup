/**
 * BDD Suite: SES attachment and delivery contracts.
 *
 * Given: a notification with valid headers and optional public or local attachments.
 * When: SES prepares and sends the raw email under the shared delivery limit.
 * Then: permitted attachments retain their bytes, and refused downloads or locations
 *       fail before the email is dispatched.
 */

import { Service } from ".";
import { DeliveryDeferredError } from "@sps/backend-utils";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SendRawEmailCommand } from "@aws-sdk/client-ses";

let mockAllowedOrigins = "";
const mockDownloadTransport = jest.fn();
jest.mock(
  "../../../../../backend/utils/src/lib/outbound-url/transport",
  () => ({
    requestOutboundUrl: (...args: unknown[]) => mockDownloadTransport(...args),
  }),
);
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get OUTBOUND_URL_ALLOWED_ORIGINS() {
    return mockAllowedOrigins;
  },
  OUTBOUND_URL_TIMEOUT_MS: 30000,
  OUTBOUND_URL_MAX_RESPONSE_BYTES: 1024 * 1024,
}));

const mockEval = jest.fn();
jest.mock("@sps/providers-kv", () => ({
  Provider: function () {
    return {
      eval: mockEval,
      get: async () =>
        JSON.stringify({
          version: "test",
          rate: 10,
          remaining: 10,
          resetAt: Date.now() + 60000,
        }),
    };
  },
}));

describe("SES message headers", () => {
  it.each(["to", "from", "subject"])(
    "rejects header injection through %s before delivery",
    async (field) => {
      const send = jest.fn();
      const service = Object.assign(Object.create(Service.prototype), {
        client: { send },
      }) as Service;
      await expect(
        service.sendEmail({
          to: "recipient@example.invalid",
          from: "sender@example.invalid",
          subject: "Summary",
          html: "<p>Summary</p>",
          [field]: "value\r\nBcc: other@example.invalid",
        }),
      ).rejects.toThrow("Validation error. Email headers");
      expect(send).not.toHaveBeenCalled();
    },
  );
});

it("keeps an explicit SES throttle retryable when writing the cooldown fails", async () => {
  mockEval
    .mockResolvedValueOnce(0)
    .mockRejectedValueOnce(new Error("Redis down"));
  const throttle = Object.assign(new Error("Daily message quota exceeded"), {
    name: "Throttling",
  });
  const send = jest.fn().mockRejectedValueOnce(throttle);
  const service = Object.assign(Object.create(Service.prototype), {
    client: { send },
  }) as Service;
  const deliver = jest.fn(
    async (dispatch: () => Promise<{ MessageId?: string }>) => {
      const result = dispatch();
      await expect(result).rejects.toBeInstanceOf(DeliveryDeferredError);
      return result;
    },
  );

  await expect(
    service.sendEmail({
      to: "recipient@example.invalid",
      from: "sender@example.invalid",
      subject: "Summary",
      html: "<p>Summary</p>",
      deliver,
    }),
  ).rejects.toMatchObject({ retryAt: expect.any(Number) });
  expect(send).toHaveBeenCalledTimes(1);
});

describe("SES attachments", () => {
  const email = {
    to: "recipient@example.invalid",
    from: "sender@example.invalid",
    subject: "Summary",
    html: "<p>Summary</p>",
  };
  let send: jest.Mock;
  let service: Service;

  beforeEach(() => {
    mockAllowedOrigins = "";
    mockDownloadTransport.mockReset();
    mockEval.mockReset().mockResolvedValue(0);
    send = jest.fn().mockResolvedValue({ MessageId: "sent" });
    service = Object.assign(Object.create(Service.prototype), {
      blockedAttachmentsRecievers: [],
      client: { send },
    }) as Service;
  });

  it.each([
    "HTTPS://93.184.215.14/receipt.txt?token=for-download-only",
    "http://127.0.0.1:8080/receipt.txt",
  ])(
    "includes the bytes of a public or explicitly allowed attachment (%s)",
    async (url) => {
      if (url.startsWith("http:")) {
        mockAllowedOrigins = "http://127.0.0.1:8080";
      }
      mockDownloadTransport.mockResolvedValue({
        response: new Response("Receipt data"),
        close: async () => undefined,
      });
      const signal = AbortSignal.timeout(10000);

      await expect(
        service.sendEmail({
          ...email,
          filePaths: [url],
          signal,
        }),
      ).resolves.toEqual({ MessageId: "sent" });
      expect(send).toHaveBeenCalledTimes(1);
      const command: SendRawEmailCommand = send.mock.calls[0][0];
      const raw = Buffer.from(command.input.RawMessage!.Data!).toString("utf8");
      expect(raw).toContain(
        'Content-Disposition: attachment; filename="receipt.txt"',
      );
      expect(raw).not.toContain("for-download-only");
      expect(raw).toContain(Buffer.from("Receipt data").toString("base64"));
      expect(mockDownloadTransport).toHaveBeenCalledTimes(1);
    },
  );

  it("refuses a private URL before an attachment request or email dispatch", async () => {
    await expect(
      service.sendEmail({
        ...email,
        filePaths: ["http://127.0.0.1/receipt.txt"],
      }),
    ).rejects.toThrow("public addresses only");
    expect(mockDownloadTransport).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("cancels the attachment download before dispatch when delivery is aborted", async () => {
    const controller = new AbortController();
    mockDownloadTransport.mockImplementation(
      async (_target, _request, signal: AbortSignal) => {
        controller.abort(new Error("Delivery cancelled"));
        signal.throwIfAborted();
        throw new Error("Download was not cancelled");
      },
    );
    await expect(
      service.sendEmail({
        ...email,
        filePaths: ["https://93.184.215.14/receipt.txt"],
        signal: controller.signal,
      }),
    ).rejects.toThrow("Delivery cancelled");
    expect(send).not.toHaveBeenCalled();
  });

  it("does not send an HTTP error page as an email attachment", async () => {
    mockDownloadTransport.mockResolvedValue({
      response: new Response("Not found", { status: 404 }),
      close: async () => undefined,
    });
    await expect(
      service.sendEmail({
        ...email,
        filePaths: ["https://93.184.215.14/receipt.txt"],
      }),
    ).rejects.toThrow("SES attachment download failed: 404");
    expect(send).not.toHaveBeenCalled();
  });

  it("reads local files in public but refuses paths and symlinks outside it", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sps-ses-attachments-"));
    const cwd = jest.spyOn(process, "cwd").mockReturnValue(directory);
    try {
      await mkdir(join(directory, "public"));
      await writeFile(
        join(directory, "public", "receipt.txt"),
        "Local receipt",
      );
      await writeFile(join(directory, "outside.txt"), "Outside public");
      await symlink(
        join(directory, "outside.txt"),
        join(directory, "public", "link.txt"),
      );

      await expect(
        service.sendEmail({ ...email, filePaths: ["/receipt.txt"] }),
      ).resolves.toEqual({ MessageId: "sent" });
      const command: SendRawEmailCommand = send.mock.calls[0][0];
      const raw = Buffer.from(command.input.RawMessage!.Data!).toString("utf8");
      expect(raw).toContain(Buffer.from("Local receipt").toString("base64"));
      send.mockClear();
      for (const filePath of [
        "../outside.txt",
        "link.txt",
        "file:///outside.txt",
        "//host/share/file.txt",
      ]) {
        await expect(
          service.sendEmail({ ...email, filePaths: [filePath] }),
        ).rejects.toThrow("Invalid SES attachment path");
      }
      expect(send).not.toHaveBeenCalled();
      expect(mockDownloadTransport).not.toHaveBeenCalled();
    } finally {
      cwd.mockRestore();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
