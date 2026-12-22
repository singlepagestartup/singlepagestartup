import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType, parseSingleFileUpload } from "@sps/backend-utils";
import { applyOutputSchema } from "@sps/shared-backend-api";
import { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    try {
      const body = await c.req.parseBody({ all: true });
      const input = parseSingleFileUpload(body);
      const { entity, statusCode } =
        await this.service.findOrCreateUpload(input);
      return c.json(
        { data: applyOutputSchema({ c, service: this.service, data: entity }) },
        statusCode,
      );
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
