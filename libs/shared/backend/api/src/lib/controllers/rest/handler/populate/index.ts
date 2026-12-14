import "reflect-metadata";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { inject, injectable } from "inversify";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  PRIVATE_RESPONSE_CONTEXT_KEY,
  RBAC_PRIVILEGED_CONTEXT_KEY,
} from "@sps/shared-utils";
import { DI } from "../../../../di/constants";
import type { IParseQueryMiddlewareGeneric } from "../../../../middleware";
import type { IService } from "../../../../service";

interface IPopulateContext {
  Variables: IParseQueryMiddlewareGeneric["Variables"] & {
    [RBAC_PRIVILEGED_CONTEXT_KEY]?: boolean;
    [PRIVATE_RESPONSE_CONTEXT_KEY]?: boolean;
  };
}

@injectable()
export class Handler<DTO extends Record<string, unknown>> {
  constructor(@inject(DI.IService) private readonly service: IService<DTO>) {}

  async execute(c: Context<IPopulateContext>): Promise<Response> {
    c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
    c.header("Cache-Control", "private, no-store");
    if (c.get(RBAC_PRIVILEGED_CONTEXT_KEY) !== true) {
      throw new HTTPException(403, {
        message: "Permission error. Operator credentials required",
      });
    }
    if (!this.service.populate) {
      throw new HTTPException(404, {
        message: "Not Found error. This resource does not support populate",
      });
    }

    try {
      const { filters, orderBy, offset, limit } = c.var.parsedQuery;
      const data = await this.service.populate({
        params: { filters, orderBy, offset, limit },
      });
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
