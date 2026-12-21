import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/topic/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as SendAll } from "../startup/send-all";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);

    this.service = service;

    this.bindHttpRoutes([
      {
        method: "POST",
        path: "/send-all",
        handler: this.sendAll,
      },
      ...this.httpRoutes,
    ]);
  }

  async sendAll(c: Context, next: any): Promise<Response> {
    return new SendAll(this.service).execute(c, next);
  }
}
