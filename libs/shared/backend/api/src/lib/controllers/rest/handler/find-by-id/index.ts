import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { Next } from "hono/types";
import { inject, injectable } from "inversify";
import { DI } from "../../../../di/constants";
import { type IService } from "../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { applyOutputSchema } from "../../../../output-schema";
import { recordRouteFor } from "../../../../repository/database/record-access";
import type { IFilter } from "../../../../query-builder/filters";

@injectable()
export class Handler<
  C extends Context,
  SCHEMA extends Record<string, unknown>,
> {
  constructor(@inject(DI.IService) private service: IService<SCHEMA>) {}

  async execute(c: C, next: Next, filters: IFilter[] = []): Promise<Response> {
    try {
      if (
        recordRouteFor(this.service.repository?.configuration?.repository) &&
        !c.res.headers.has("Cache-Control")
      ) {
        c.header("Cache-Control", "private, no-store");
      }
      const uuid = c.req.param("uuid");

      if (!uuid) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      const data = filters.length
        ? (
            await this.service.find({
              params: {
                filters: {
                  and: [
                    { column: "id", method: "eq", value: uuid },
                    ...filters,
                  ],
                },
                limit: 1,
              },
            })
          )[0]
        : await this.service.findById({ id: uuid });

      if (!data || !Object.keys(data).length) {
        throw new Error("Not Found error. Not Found entity with id: " + uuid);
      }

      return c.json({
        data: applyOutputSchema({ c, service: this.service, data }),
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
