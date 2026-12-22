import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DefaultApp } from "@sps/shared-backend-api";
import type { IModel } from "@sps/ecommerce/relations/orders-to-products/sdk/model";

@injectable()
@injectFromBase()
export class App extends DefaultApp<IModel> {}
