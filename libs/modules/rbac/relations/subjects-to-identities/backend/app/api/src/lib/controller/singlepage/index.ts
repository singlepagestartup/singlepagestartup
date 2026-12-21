import "reflect-metadata";
import { inject, injectable } from "inversify";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  DI,
  RESTController,
  withRecordReadScope,
} from "@sps/shared-backend-api";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import {
  route,
  type IModel,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly identities: Service) {
    super(identities);
    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/admin-records",
        handler: this.adminRecords,
        administratorOnly: true,
      },
      {
        method: "DELETE",
        path: "/admin-records/:id",
        handler: this.deleteAdminRecord,
      },
      ...this.httpRoutes,
    ]);
  }

  private async adminRecords(context: Context) {
    try {
      context.header("Cache-Control", "private, no-store");
      const data = await withRecordReadScope(
        route,
        context,
        () => this.identities.adminRecords(context.var.parsedQuery),
        false,
        this.identities.repository.appAssembly,
      );
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async deleteAdminRecord(context: Context) {
    try {
      const id = context.req.param("id");
      if (!id || !UUID_VALUE_REGEX.test(id)) {
        throw new Error("Validation error. Invalid relation ID");
      }

      const data = await this.identities.deleteAdminRecord(id);
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
