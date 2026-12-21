import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/crm/relations/tasks-to-stages/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<
  IModel & Record<string, unknown>
> {}
