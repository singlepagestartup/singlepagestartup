import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DefaultApp } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";

@injectable()
@injectFromBase()
export class App extends DefaultApp<IModel> {}
