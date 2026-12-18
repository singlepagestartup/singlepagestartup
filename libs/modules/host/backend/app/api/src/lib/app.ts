import "reflect-metadata";
import {
  DI,
  defaultAppAssembly,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
  type IDefaultApp,
  type IContentModule,
  type IModuleApp,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Apps } from "./apps";
import { configurePageRouteSources } from "@sps/host/models/page/backend/app/api/src/lib/service/singlepage/routing";
import { configurePageContentModules } from "@sps/host/models/page/backend/app/api/src/lib/service/singlepage/content/configuration";

export function configureHostRouting(
  assembly: IAppAssembly,
  modules: Record<
    string,
    Pick<IDefaultApp, "describeRoutes" | "publicSlugIds">
  >,
  contentRegistries?: Readonly<Record<string, IContentModule>>,
): void {
  configurePageContentModules(
    assembly,
    Object.keys(modules),
    contentRegistries,
  );
  configurePageRouteSources(assembly, () =>
    Object.entries(modules).flatMap(([name, module]) =>
      module.describeRoutes().map(({ route, resource }) => ({
        name: name + "." + route.slice(1),
        route: "/api/" + name + route,
        resource,
        ...(module.publicSlugIds && {
          publicSlugIds: (slug: string, limit: number) =>
            module.publicSlugIds!(route, slug, limit),
        }),
      })),
    ),
  );
}

export interface IApp extends IModuleApp<Apps> {
  readonly legacyPublicLists: boolean;
  configureRouting(
    modules: Record<
      string,
      Pick<IDefaultApp, "describeRoutes" | "publicSlugIds">
    >,
    contentRegistries?: Readonly<Record<string, IContentModule>>,
  ): void;
}

@injectable()
export class App extends ModuleApp<Apps> implements IApp {
  // Host list and count routes were public before record permissions.
  readonly legacyPublicLists = true;

  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly)
    private readonly assembly: IAppAssembly = defaultAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
  }

  configureRouting(
    modules: Record<
      string,
      Pick<IDefaultApp, "describeRoutes" | "publicSlugIds">
    >,
    contentRegistries?: Readonly<Record<string, IContentModule>>,
  ) {
    configureHostRouting(this.assembly, modules, contentRegistries);
  }
}
