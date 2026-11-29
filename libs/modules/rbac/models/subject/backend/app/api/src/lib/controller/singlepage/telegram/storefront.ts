import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { TELEGRAM_SERVICE_STORE_SLUG } from "@sps/shared-utils";
import type { Service } from "../../../service";
import { Service as Storefront } from "../../../service/singlepage/telegram/storefront";

const telegramId = z.string().regex(/^[1-9]\d{0,15}$/);
const caller = z.object({
  fromId: telegramId,
  chatId: telegramId,
  operationKey: z.uuid(),
  language: z.enum(["ru", "en"]),
});
const request = z.discriminatedUnion("kind", [
  caller.extend({ kind: z.literal("start") }).strict(),
  caller
    .extend({
      kind: z.literal("button"),
      telegramMessageId: telegramId,
      value: z.string().min(1).max(64),
    })
    .strict(),
  caller
    .extend({
      kind: z.literal("text"),
      text: z.string().max(8000),
      telegramMessageId: telegramId,
      replyToMessageId: telegramId.optional(),
      replyToCustomerMessageId: telegramId.optional(),
    })
    .strict(),
]);

export class Handler {
  constructor(private readonly subject: Service) {}

  async execute(c: Context) {
    try {
      if (!TELEGRAM_SERVICE_STORE_SLUG) {
        throw new HTTPException(404);
      }
      const body = await c.req.parseBody({ all: true });
      const rawData = body["data"];
      if (typeof rawData !== "string") {
        throw new HTTPException(400, {
          message: "Invalid Telegram storefront request",
        });
      }
      const { fromId, chatId, ...turn } = request.parse(JSON.parse(rawData));
      if (fromId !== chatId) {
        throw new HTTPException(403);
      }
      const rawFiles = body["files"];
      const fileParts = Array.isArray(rawFiles) ? rawFiles : [rawFiles];
      const files = z
        .array(z.instanceof(File))
        .parse(rawFiles === undefined ? [] : fileParts);
      if (turn.kind !== "text" && files.length) {
        throw new HTTPException(400);
      }
      const storefront = new Storefront(
        this.subject,
        TELEGRAM_SERVICE_STORE_SLUG,
        chatId,
      );
      c.header("Cache-Control", "private, no-store");
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      const customer = await this.subject.telegramStorefrontCustomer(fromId);
      const data = await storefront.turn(customer.id, turn, files);
      return c.json({ data });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      if (error instanceof SyntaxError || error instanceof z.ZodError) {
        throw new HTTPException(400, {
          message: "Invalid Telegram storefront request",
        });
      }
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
