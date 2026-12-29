import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/chat/backend/repository/database";
import { Context, Next } from "hono";
import { Service } from "../../service";
import { Handler as FindByIdMessageFind } from "../startup/message/find";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.service = service;
    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/:id/messages",
        handler: this.findByIdMessageFind,
      },
      ...this.httpRoutes,
    ]);
  }

  async findByIdMessageFind(c: Context, next: Next): Promise<Response> {
    return new FindByIdMessageFind(this.service).execute(c, next);
  }
}
