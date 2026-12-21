import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<{
  [K in keyof IAdminRecord]: IAdminRecord[K];
}> {}
