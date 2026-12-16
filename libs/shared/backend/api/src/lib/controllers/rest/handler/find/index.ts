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
  applyOutputSchema,
  recordCollectionMetadata,
} from "../../../../output-schema";
import {
  isAdminRecordCollection,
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
      const find = () => this.service.find({ params: c.var.parsedQuery });
      if (config && route) {
        c.header("Cache-Control", "private, no-store");
        // Admin lists have their own permission and may have no detail endpoint.
        if (!isAdminRecordCollection(c.req.path, route)) {
          const rows = await withRecordReadScope(
            route,
            c,
            find,
            false,
            this.service.repository?.appAssembly,
          );
          const result = recordCollectionMetadata(
            rows,
            config.seed.type === "relation",
          );
          return c.json(result);
        }
      }
      const data = await find();

      return c.json({
        data: applyOutputSchema({ c, service: this.service, data }),
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
