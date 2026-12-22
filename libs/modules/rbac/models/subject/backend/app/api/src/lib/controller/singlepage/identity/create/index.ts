import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { Service } from "../../../../service";

export class Handler {
  constructor(readonly service: Service) {}

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const subjectId = c.req.param("uuid");
      const body = await c.req.parseBody();
      if (!subjectId || typeof body["data"] !== "string") {
        throw new Error("Validation error. Invalid identity request");
      }

      const data = JSON.parse(body["data"]);
      const entity = await this.service.ethereumVirtualMachine.link(
        subjectId,
        data,
      );
      return c.json({ data: entity }, 201);
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
