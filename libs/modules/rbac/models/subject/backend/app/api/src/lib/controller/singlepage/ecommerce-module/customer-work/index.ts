import {
  authorization,
  getFileContentHeaders,
  getHttpErrorType,
} from "@sps/backend-utils";
import { customerWorkTelegramCheckoutSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { z } from "zod";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Service } from "../../../../service";

export class Handler {
  constructor(private readonly subject: Service) {}

  async attachment(c: Context) {
    try {
      const scope = z
        .object({
          id: z.uuid(),
          threadId: z.uuid(),
          messageId: z.uuid(),
          attachmentId: z.uuid(),
        })
        .safeParse(c.req.param());
      if (!scope.success) {
        throw new Error("Validation error. Select a message attachment");
      }
      const { id: customerId, threadId, messageId, attachmentId } = scope.data;
      return await this.subject.customerWork.attachment({
        customerId,
        threadId,
        messageId,
        attachmentId,
        request: c.req.raw,
      });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  async forThread(c: Context) {
    try {
      const scope = z
        .object({ id: z.uuid(), threadId: z.uuid() })
        .safeParse(c.req.param());
      if (!scope.success) {
        throw new Error("Validation error. Select a customer thread");
      }
      const data = await this.subject.customerWork.viewForThread(
        scope.data.id,
        scope.data.threadId,
      );
      c.header("Cache-Control", "private, no-store");
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  async telegramCheckout(c: Context) {
    try {
      const callback = customerWorkTelegramCheckoutSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!callback.success) {
        throw new Error("Validation error. Invalid Telegram checkout callback");
      }
      await this.subject.customerWork.checkoutFromTelegram(callback.data);
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      c.header("Cache-Control", "private, no-store");
      return c.body(null, 204);
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}

export function messageAttachmentResponse(
  file: { name: string; size: number; bytes: Uint8Array },
  method: string,
  contentType = "application/octet-stream",
) {
  const headers = getFileContentHeaders(file.name, contentType);
  headers.set("Content-Type", contentType);
  headers.set("Content-Length", String(file.size));
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "sandbox; default-src 'none'");
  headers.set("Cache-Control", "private, no-store");
  headers.set("Vary", "Authorization, Cookie");
  const filename = encodeURIComponent(file.name).replace(
    /['()*]/g,
    (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  headers.set(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${filename}`,
  );
  const body = method === "HEAD" ? null : Uint8Array.from(file.bytes);
  return new Response(body, { headers });
}
