import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { Next } from "hono/types";
import { inject, injectable } from "inversify";
import { DI } from "../../../../di/constants";
import { type IService } from "../../../../service";
import { type IParseQueryMiddlewareGeneric } from "../../../../middleware";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  approveGuestMetadata,
  recordCollectionQuery,
  isRecordCollection,
  recordRouteFor,
  withRecordReadScope,
} from "../../../../repository/database/record-access";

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
      const config = this.service.repository?.configuration?.repository;
      const route = recordRouteFor(config);
      if (!route && c.req?.path && isRecordCollection(c.req.path)) {
        throw new Error("Configuration error. Missing collection policy");
      }
      const { deleted, params } = recordCollectionQuery(c, route);
      const count = () => this.service.count({ params });
      if (route !== undefined) {
        c.header("Cache-Control", "private, no-store");
        const data = await withRecordReadScope(
          route,
          c,
          count,
          deleted,
          this.service.repository?.appAssembly,
        );
        if (!deleted && !config?.sensitive) {
          approveGuestMetadata(c);
        }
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
