import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { agentServicesCommandSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../service/singlepage/ecommerce/customer-work/agent-services";

export class Handler {
  constructor(private readonly storefront: Service) {}

  async catalog(c: Context) {
    try {
      const data = await this.storefront.catalog();
      c.header("Cache-Control", "no-store");
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  async execute(c: Context) {
    try {
      const customerId = c.req.param("id");
      if (!customerId) {
        throw new Error("Validation error. Select the customer");
      }
      c.header("Cache-Control", "private, no-store");
      if (c.req.method === "GET") {
        const data = await this.storefront.conversations(customerId, {
          channel: "web",
        });
        return c.json({ data });
      }
      const command = agentServicesCommandSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!command.success) {
        throw new Error("Validation error. Invalid storefront action");
      }
      const data = await this.storefront.execute(customerId, command.data, {
        channel: "web",
      });
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
