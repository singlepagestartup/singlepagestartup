import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { ISelectSchema } from "@sps/broadcast/models/message/backend/repository/database";

@injectable()
@injectFromBase()
export class Controller extends RESTController<ISelectSchema> {}
