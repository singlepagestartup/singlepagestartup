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

    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        {
          method: "GET",
          path: "/",
          handler: this.find,
        },
        {
          method: "GET",
          path: "/count",
          handler: this.count,
        },
        {
          method: "GET",
          path: "/:uuid",
          handler: this.findById,
        },
        {
          method: "POST",
          path: "/",
          handler: this.create,
        },
        {
          method: "PATCH",
          path: "/:uuid",
          handler: this.update,
        },
        {
          method: "DELETE",
          path: "/:uuid",
          handler: this.delete,
        },
        {
          method: "POST",
          path: "/send-all",
          handler: this.sendAll,
        },
      ]),
    );
  }

  async sendAll(c: Context, next: any): Promise<Response> {
    return new SendAll(this.service).execute(c, next);
  }
}
