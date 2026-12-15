import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { Next } from "hono/types";
import { inject, injectable } from "inversify";
import { DI } from "../../../../di/constants";
import { type IService } from "../../../../service";
import { type IParseQueryMiddlewareGeneric } from "../../../../middleware";
import { getHttpErrorType } from "@sps/backend-utils";
import { isContentCollection } from "@sps/shared-utils";
import { withRecordReadScope } from "../../../../repository/database/record-access";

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
      const route =
        this.service.repository?.configuration?.repository.recordRoute;
      if (
        !route &&
        isContentCollection(c.req?.path?.replace(/\/count\/?$/, ""))
      ) {
        throw new Error("Configuration error. Missing collection policy");
      }
      const count = () => this.service.count({ params: c.var.parsedQuery });
      if (route !== undefined) {
        c.header("Cache-Control", "private, no-store");
        const data = await withRecordReadScope(route, c, count);
        return c.json({ data });
      }
      const data = await count();
      return c.json({ data });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
