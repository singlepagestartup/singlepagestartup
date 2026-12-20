import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  DI,
  RESTController,
  type IQueryBuilderFilter,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/chat/backend/repository/database";
import { Context, Next } from "hono";
import { Service } from "../../service";
import { Handler as MessageFind } from "../startup/message/find";
import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;
  protected override nonOperatorReadFilters: IQueryBuilderFilter[] = [
    {
      column: "variant",
      method: "ne",
      value: PLACED_ORDER_SUPPORT_CHAT_VARIANT,
    },
  ];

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
          method: "GET",
          path: "/:id/messages",
          handler: this.messageFind,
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
      ]),
    );
  }

  async messageFind(c: Context, next: Next): Promise<Response> {
    return new MessageFind(this.service).execute(c, next);
  }
}
