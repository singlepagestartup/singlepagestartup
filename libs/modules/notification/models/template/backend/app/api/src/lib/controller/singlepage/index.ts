import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/template/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Render } from "../startup/render";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);

    this.service = service;

    this.bindHttpRoutes([
      {
        method: "POST",
        path: "/:uuid/render",
        handler: this.render,
      },
      ...this.httpRoutes,
    ]);
  }

  async render(c: Context, next: any): Promise<Response> {
    return new Render(this.service).execute(c, next);
  }
}
