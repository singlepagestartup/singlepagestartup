import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { Next } from "hono/types";
import { inject, injectable } from "inversify";
import { DI } from "../../../../di/constants";
import { type IService } from "../../../../service";
import { type IParseQueryMiddlewareGeneric } from "../../../../middleware";
import { getHttpErrorType } from "@sps/backend-utils";
import { applyOutputSchema } from "../../../../output-schema";

@injectable()
export class Handler<
  C extends Context,
  SCHEMA extends Record<string, unknown>,
> {
  constructor(@inject(DI.IService) private service: IService<SCHEMA>) {}

  async execute(
    c: Context<IParseQueryMiddlewareGeneric>,
    next: Next,
  ): Promise<Response> {
    try {
      const metadata = await this.service.findMetadata?.({
        params: c.var.parsedQuery,
      });
      if (metadata !== undefined) {
        c.header("Cache-Control", "private, no-store");
        return c.json({
          data: metadata.map(({ id, orderIndex }) => ({ id, orderIndex })),
        });
      }
      const data = await this.service.find({
        params: c.var.parsedQuery,
      });

      return c.json({
        data: applyOutputSchema({ c, service: this.service, data }),
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
