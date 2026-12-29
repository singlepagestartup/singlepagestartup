import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { withRecordReadScope } from "@sps/shared-backend-api";
import { route } from "@sps/ecommerce/models/product/sdk/model";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization, Cookie");
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC secret key not found");
      }

      const id = c.req.param("id");

      if (!id) {
        throw new Error("Validation error. Invalid id. Got: " + id);
      }

      const entity = await withRecordReadScope(
        route,
        c,
        () => this.service.findByIdPopulate({ id }),
        true,
        this.service.repository.appAssembly,
      );

      return c.json({
        data: entity,
      });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
