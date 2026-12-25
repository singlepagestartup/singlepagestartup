import "reflect-metadata";
import {
  DI,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Apps } from "./apps";
import { configureCurrency, configureWallet } from "./services";
import { configureTransaction } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/bootstrap";

@injectable()
export class App extends ModuleApp<Apps> {
  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly) private readonly assembly: IAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
  }
  protected override configureApps() {
    this.assembly.getOrCreate(configureTransaction);
    this.assembly.getOrCreate(configureCurrency);
    this.assembly.getOrCreate(configureWallet);
  }
}
