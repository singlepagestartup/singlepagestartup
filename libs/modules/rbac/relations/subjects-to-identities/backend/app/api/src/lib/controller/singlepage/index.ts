import "reflect-metadata";
import { inject, injectable } from "inversify";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly identities: Service) {
    super(identities);
    this.bindHttpRoutes([
      { method: "GET", path: "/admin-records", handler: this.adminRecords },
      ...this.httpRoutes,
    ]);
  }

  private async adminRecords(context: Context) {
    try {
      const data = await this.identities.adminRecords(context.var.parsedQuery);
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
