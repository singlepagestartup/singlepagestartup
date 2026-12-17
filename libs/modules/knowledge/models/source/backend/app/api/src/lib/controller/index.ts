import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { RESTController } from "@sps/shared-backend-api";
import type { ISelectSchema } from "@sps/knowledge/models/source/backend/repository/database";

@injectable()
@injectFromBase()
export class Controller extends RESTController<ISelectSchema> {}
