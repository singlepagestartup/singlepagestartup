import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<IModel> {}
