import { ContainerModule } from "inversify";
import {
  createAppBootstrap,
  DI,
  ExceptionFilter,
  type IExceptionFilter,
  type IAppAssembly,
} from "@sps/shared-backend-api";
import { createService as createTransactionService } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import { Configuration } from "./configuration";
import { Repository } from "./repository";
import { Controller } from "./controller";
import { Service } from "./service";
import { App } from "./app";

export type IBootstrapResult = Awaited<ReturnType<typeof bootstrap>>;

const bindings = new ContainerModule(({ bind }) => {
  bind<IExceptionFilter>(DI.IExceptionFilter).to(ExceptionFilter);
  bind<App>(DI.IApp).to(App);
  bind<Controller>(DI.IController).to(Controller).inSingletonScope();
  bind<Repository>(DI.IRepository).to(Repository);
  bind<Service>(DI.IService).to(Service).inSingletonScope();
  bind<Configuration>(DI.IConfiguration).to(Configuration);
});

// Both the Billing registry and directly bootstrapped Payment Intents use
// the same ledger and the active assembly's settlement implementation.
export function configureTransaction(assembly: IAppAssembly) {
  const transaction = createTransactionService(assembly);
  transaction.configureInvoiceSettlement(createService);
  return transaction;
}

export const serviceBootstrap = createAppBootstrap<App, Service>(
  bindings,
  (_container, assembly) => {
    assembly.getOrCreate(configureTransaction);
  },
);
export const { bootstrap, createService } = serviceBootstrap;
