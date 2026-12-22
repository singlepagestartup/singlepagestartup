import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/wallets-to-currencies/sdk/model";

// Subject operations own balance changes.
@injectable()
@injectFromBase()
export class Controller extends RESTController<IModel> {}
