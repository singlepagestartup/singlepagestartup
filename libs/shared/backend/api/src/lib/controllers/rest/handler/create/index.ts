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
  constructor(@inject(DI.IService) private service: IService<SCHEMA>) {}

  async execute(c: C, next: Next): Promise<Response> {
    try {
      const body = await c.req.parseBody();

      const data = parseJsonFormData(body.data);

      const entity = await this.service.create({ data });

      return c.json(
        {
          data: applyOutputSchema({ c, service: this.service, data: entity }),
        },
        201,
      );
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
