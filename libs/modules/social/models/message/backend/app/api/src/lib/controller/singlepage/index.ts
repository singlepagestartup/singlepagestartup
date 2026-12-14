import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  RESTController,
  type IQueryBuilderFilter,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/message/backend/repository/database";
import { PLACED_ORDER_SUPPORT_MESSAGE_VARIANT } from "@sps/social/models/message/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  protected override nonOperatorReadFilters: IQueryBuilderFilter[] = [
    {
      column: "variant",
      method: "ne",
      value: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
    },
  ];
}
