import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Controller extends RESTController<typeof Table.$inferSelect> {
  override httpRoutes = this.administrativeHttpRoutes([
    {
      method: "GET" as const,
      path: "/admin-records",
      handler: this.find.bind(this),
    },
  ]);
}
