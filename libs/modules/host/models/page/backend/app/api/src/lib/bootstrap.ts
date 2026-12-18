import { logger } from "@sps/backend-utils";
import { ContainerModule } from "inversify";
import {
  createAppBootstrap,
  DI,
  defaultAppAssembly,
  ExceptionFilter,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { Configuration } from "./configuration";
import { Repository } from "./repository";
import { Controller } from "./controller";
import { Service } from "./service";
import { App } from "./app";
import { getPageRouteSourceProvider } from "./service/singlepage/routing";

const bindings = new ContainerModule(({ bind }) => {
  bind<IExceptionFilter>(DI.IExceptionFilter).to(ExceptionFilter);
  bind<App>(DI.IApp).to(App);
  bind<Controller>(DI.IController).to(Controller).inSingletonScope();
  bind<Repository>(DI.IRepository).to(Repository);
  bind<Service>(DI.IService).to(Service).inSingletonScope();
  bind<Configuration>(DI.IConfiguration).to(Configuration);
});

export const serviceBootstrap = createAppBootstrap<App, Service>(bindings);
export const { bootstrap, createService } = serviceBootstrap;

export function startPageIndexing(assembly = defaultAppAssembly) {
  if (process.env.INDEXNOW_AFTER_SEED !== "true") return;
  try {
    createService(assembly).indexing.start();
  } catch {
    logger.warn({ event: "indexnow.seed.start-failed" });
  }
}

const searchAssemblies = new WeakSet<IAppAssembly>();

export function startPageSearch(assembly = defaultAppAssembly) {
  if (searchAssemblies.has(assembly) || !getPageRouteSourceProvider(assembly)) {
    return;
  }
  createService(assembly).search.start();
  searchAssemblies.add(assembly);
}
