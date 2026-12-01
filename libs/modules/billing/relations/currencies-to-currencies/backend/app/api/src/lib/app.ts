import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DefaultApp } from "@sps/shared-backend-api";
import { Observation } from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class App extends DefaultApp<(typeof Observation)["$inferSelect"]> {}
