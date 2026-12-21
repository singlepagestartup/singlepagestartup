import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<IModel> {}
