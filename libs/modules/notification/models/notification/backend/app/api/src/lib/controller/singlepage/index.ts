import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/notification/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Send } from "../startup/send";
import { Handler as Update } from "../startup/update";
import { Handler as Delete } from "../startup/delete";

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
          path: "/:uuid/send",
          handler: this.send,
        },
      ]),
    );
  }

  async send(c: Context, next: any): Promise<Response> {
    return new Send(this.service).execute(c, next);
  }

  async update(c: Context, next: any): Promise<Response> {
    return new Update(this.service).execute(c, next);
  }

  async delete(c: Context, next: any): Promise<Response> {
    return new Delete(this.service).execute(c, next);
  }
}
