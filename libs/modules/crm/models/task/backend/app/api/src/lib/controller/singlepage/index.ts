import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { ITaskRecord } from "@sps/crm/models/task/sdk/model";

@injectable()
@injectFromBase()
export class Controller extends RESTController<{
  [K in keyof ITaskRecord]: ITaskRecord[K];
}> {}
