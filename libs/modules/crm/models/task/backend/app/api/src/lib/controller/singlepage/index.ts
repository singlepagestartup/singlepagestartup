import "reflect-metadata";
import { inject, injectable } from "inversify";
import type { Context } from "hono";
import {
  applyOutputSchema,
  DI,
  RESTController,
  type IParseQueryMiddlewareGeneric,
} from "@sps/shared-backend-api";
import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<{
  [K in keyof IAdminRecord]: IAdminRecord[K];
}> {
  constructor(@inject(DI.IService) private readonly task: Service) {
    super(task);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes(
        [
          {
            method: "GET",
            path: "/admin-records",
            handler: this.findAdminRecords,
          },
        ],
        task.administrativeTaskRecords(),
        true,
      ),
    );
  }

  private async findAdminRecords(
    context: Context<IParseQueryMiddlewareGeneric>,
  ) {
    const data = await this.task.findAdminRecords({
      params: context.var.parsedQuery,
    });
    return context.json({
      data: applyOutputSchema({ c: context, service: this.task, data }),
    });
  }
}
