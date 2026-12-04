import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DefaultApp } from "@sps/shared-backend-api";
import type { ITransactionDetails } from "@sps/billing/models/transaction/sdk/model";

@injectable()
@injectFromBase()
export class App extends DefaultApp<ITransactionDetails> {}
