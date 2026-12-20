import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { Next } from "hono/types";
import { inject, injectable } from "inversify";
import { type IService } from "../../../../service";
import { DI } from "../../../../di/constants";
import { getHttpErrorType, parseJsonFormData } from "@sps/backend-utils";
import { applyOutputSchema } from "../../../../output-schema";

@injectable()
export class Handler<
  C extends Context,
  SCHEMA extends Record<string, unknown>,
> {
  constructor(
    @inject(DI.IService)
    private service: Pick<IService<SCHEMA>, "repository" | "update">,
  ) {}

  async execute(c: C, next: Next): Promise<Response> {
    try {
      const uuid = c.req.param("uuid");
      const body = await c.req.parseBody();

      if (!uuid) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      const data = parseJsonFormData(body.data);

      const entity = await this.service.update({ id: uuid, data });

      return c.json({
        data: applyOutputSchema({ c, service: this.service, data: entity }),
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
