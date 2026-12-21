import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/transactions-to-wallets/sdk/model";

// The posting service manages the wallets attached to a transaction.
@injectable()
@injectFromBase()
export class Controller extends RESTController<IModel> {}
