import { App } from "./app";
import { Apps } from "./apps";
import {
  createAppBootstrap,
  createModuleBootstrap,
  DI,
  ExceptionFilter,
  IExceptionFilter,
} from "@sps/shared-backend-api";
import { ContainerModule } from "inversify";

const bindings = new ContainerModule(({ bind }) => {
  bind<IExceptionFilter>(DI.IExceptionFilter).to(ExceptionFilter);
  bind<App>(DI.IApp).to(App);
});

export const moduleBootstrap = createModuleBootstrap(
  createAppBootstrap<App>(bindings),
  (assembly) => new Apps(assembly),
);
export const { bootstrap } = moduleBootstrap;
