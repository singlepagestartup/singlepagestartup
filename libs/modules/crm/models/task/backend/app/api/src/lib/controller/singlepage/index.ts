import "reflect-metadata";
import { inject, injectable } from "inversify";
import type { Context } from "hono";
import {
  applyOutputSchema,
  DI,
  RESTController,
  type IParseQueryMiddlewareGeneric,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/task/backend/repository/database";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<typeof Table.$inferSelect> {
  constructor(@inject(DI.IService) private readonly task: Service) {
    super(task);
    this.bindHttpRoutes([
      { method: "GET", path: "/admin-records", handler: this.findAdminRecords },
    ]);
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
