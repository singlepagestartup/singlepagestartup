import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { TELEGRAM_SERVICE_STORE_SLUG } from "@sps/shared-utils";
import { agentServicesCommandSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/agent-services";
import type { Service } from "../../../service";
import { Service as Storefront } from "../../../service/singlepage/telegram/storefront";

const telegramId = z.string().regex(/^[1-9]\d{0,15}$/);
const caller = z.object({ fromId: telegramId, chatId: telegramId });
const request = z.discriminatedUnion("action", [
  caller.extend({ action: z.literal("catalog") }).strict(),
  caller.extend({ action: z.literal("conversations") }).strict(),
  caller
    .extend({
      action: z.literal("command"),
      command: agentServicesCommandSchema.refine(
        ({ operation }) => operation !== "order-recommendation",
      ),
    })
    .strict(),
  caller
    .extend({
      action: z.literal("order-recommendation"),
      productId: z.uuid(),
      telegramMessageId: telegramId,
    })
    .strict(),
  caller
    .extend({
      action: z.literal("message"),
      text: z.string().max(8000),
      messageId: telegramId,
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
      const input = request.parse(JSON.parse(rawData));
      if (input.fromId !== input.chatId) {
        throw new HTTPException(403);
      }
      const rawFiles = body["files"];
      const fileParts = Array.isArray(rawFiles) ? rawFiles : [rawFiles];
      const files = z
        .array(z.instanceof(File))
        .parse(rawFiles === undefined ? [] : fileParts);
      if (input.action !== "message" && files.length) {
        throw new HTTPException(400);
      }
      const storefront = new Storefront(
        this.subject,
        TELEGRAM_SERVICE_STORE_SLUG,
        input.chatId,
      );
      c.header("Cache-Control", "private, no-store");
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      if (input.action === "catalog") {
        const data = await storefront.catalog();
        return c.json({ data });
      }
      const customer = await this.subject.telegramStorefrontCustomer(
        input.fromId,
      );
      if (input.action === "conversations") {
        const data = await storefront.conversations(customer.id);
        return c.json({ data });
      }
      if (input.action === "command") {
        const data = await storefront.command(customer.id, input.command);
        return c.json({ data });
      }
      if (input.action === "order-recommendation") {
        const data = await storefront.orderRecommendation(customer.id, input);
        return c.json({ data });
      }
      const data = await storefront.message(customer.id, { ...input, files });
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
