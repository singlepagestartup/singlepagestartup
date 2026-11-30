import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/store/backend/repository/database";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.bindHttpRoutes([
      ...this.httpRoutes,
      {
        method: "GET",
        path: "/:store/products",
        handler: async (c: Context) => {
          const ref = z
            .union([z.uuid(), z.literal("primary")])
            .safeParse(c.req.param("store"));
          if (!ref.success)
            throw new HTTPException(400, { message: "Invalid store ID" });
          try {
            const data = await service.products(ref.data);
            c.header("Cache-Control", "no-store");
            return c.json({ data });
          } catch (error) {
            const { status, message, details } = getHttpErrorType(error);
            throw new HTTPException(status, { message, cause: details });
          }
        },
      },
    ]);
  }
}
