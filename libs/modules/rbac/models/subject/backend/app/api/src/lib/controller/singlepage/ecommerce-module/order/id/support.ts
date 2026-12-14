import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { PRIVATE_RESPONSE_CONTEXT_KEY } from "@sps/shared-utils";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../../../service";

export class Handler {
  constructor(private readonly support: Service["placedOrderSupport"]) {}

  async execute(c: Context) {
    c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
    const orderId = z.uuid().safeParse(c.req.param("orderId"));
    if (!orderId.success) {
      throw new HTTPException(422, { message: "Invalid order ID" });
    }
    try {
      const data = await this.support.open({
        subjectId: c.get("signedInSubjectId"),
        orderId: orderId.data,
      });
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
