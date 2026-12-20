import "reflect-metadata";
import { Hono, type Env } from "hono";
import { inject, injectable, unmanaged } from "inversify";
import {
  registerAdministrativeRoute,
  registerRecordRoute,
} from "../../repository/database/record-access";
import { DI } from "../../di/constants";
import type { IExceptionFilter } from "../../filters";
import type { IDumpResult, ISeedResult } from "../../configuration";
import type { IContentModule } from "@sps/shared-frontend-api";
import {
  defaultAppAssembly,
  getOwningAssembly,
  type IAppAssembly,
  type IAppBootstrap,
} from "../bootstrap";
import type {
  IAppRouteDescription,
  IApp as IDefaultApp,
} from "../default/interface";
import type {
  IApp,
  IModuleApps,
  IModuleChildApp,
  IMountedApiModule,
} from "./interface";

export type { IApp, IModuleApps, IModuleAppEntry } from "./interface";

export function mountApiModules<ENV extends Env>(
  app: Hono<ENV>,
  modules: Record<string, IMountedApiModule>,
  contentRegistries?: Readonly<Record<string, IContentModule>>,
): void {
  for (const [name, module] of Object.entries(modules)) {
    module.configureRouting?.(modules, contentRegistries);
    app.route("/api/" + name, module.hono);
  }
}

export function describeModuleRoutes(
  registry: IModuleApps,
): IAppRouteDescription[] {
  return registry.apps.flatMap(({ route, app }) =>
    app
      .describeRoutes()
      .map((entry) => ({ ...entry, route: route + entry.route })),
  );
}

export function createModuleChildApp(
  owner: IAppBootstrap<IModuleChildApp, unknown>,
  assembly: IAppAssembly,
): IModuleChildApp {
  let started: IModuleChildApp | undefined;
  async function prepare() {
    const { app } = await owner.bootstrap(assembly);
    started = app;
    return app;
  }
  return {
    prepare,
    describeRoutes: () => owner.describeRoutes(assembly),
    get hono() {
      if (!started) {
        throw new Error("Initialize the module before mounting its routes");
      }
      return started.hono;
    },
    async dump(props) {
      const app = await prepare();
      return app.dump(props);
    },
    async seed(props) {
      const app = await prepare();
      return app.seed(props);
    },
  };
}

export function createModuleBootstrap<TApp extends IDefaultApp>(
  owner: IAppBootstrap<TApp, undefined>,
  createApps: (assembly: IAppAssembly) => IModuleApps,
): IAppBootstrap<TApp, undefined> {
  return {
    ...owner,
    describeRoutes(requestedAssembly = defaultAppAssembly) {
      const assembly = getOwningAssembly(owner, requestedAssembly);
      return describeModuleRoutes(assembly.getOrCreate(createApps));
    },
  };
}

@injectable()
export class App<
  APPS extends IModuleApps = IModuleApps,
  ENV extends Env = Env,
> implements IApp<APPS, ENV> {
  hono: Hono<ENV>;
  apps!: APPS;

  constructor(
    @inject(DI.IExceptionFilter) readonly exceptionFilter: IExceptionFilter,
    @unmanaged() private readonly createApps: () => APPS,
  ) {
    this.hono = new Hono<ENV>();
  }

  async init(): Promise<void> {
    this.apps = this.createApps();
    await Promise.all(
      this.apps.apps.map(async (entry) => {
        if (entry.app.prepare) {
          entry.app = await entry.app.prepare();
        }
      }),
    );
    for (const { route, app } of this.apps.apps) {
      const repository =
        app.controller?.service.repository?.configuration?.repository;
      if (repository) {
        const collection = "/api/" + repository.seed.module + route;
        registerRecordRoute(collection, repository);
        for (const operation of app.controller?.httpRoutes ?? []) {
          if (operation.administratorOnly) {
            registerAdministrativeRoute(
              collection + operation.path,
              operation.method,
            );
          }
        }
      }
    }
    await this.configureApps();
    this.useRoutes();
    this.hono.onError(this.exceptionFilter.catch.bind(this.exceptionFilter));
  }

  protected configureApps(): void | Promise<void> {}

  describeRoutes(): IAppRouteDescription[] {
    return describeModuleRoutes(this.apps);
  }

  async publicSlugIds(
    route: string,
    slug: string,
    limit: number,
  ): Promise<string[]> {
    const entry = this.apps.apps.find((candidate) => candidate.route === route);
    const repository = entry?.app.controller?.service.repository;
    if (repository?.publicSlugIds) {
      return repository.publicSlugIds(slug, limit);
    }
    const branch = this.apps.apps.find(
      (candidate) =>
        route.startsWith(candidate.route + "/") && candidate.app.publicSlugIds,
    );
    if (branch?.app.publicSlugIds) {
      return branch.app.publicSlugIds(
        route.slice(branch.route.length),
        slug,
        limit,
      );
    }
    throw new Error("Configuration error. Public slug route is unavailable");
  }

  useRoutes(): void {
    this.apps.apps.forEach(({ route, app }) =>
      this.hono.route(route, app.hono),
    );
  }

  async dump(props?: {
    type?: "model" | "relation";
    dumps: IDumpResult[];
  }): Promise<IDumpResult[]> {
    const dumps: IDumpResult[] = [];
    await Promise.all(
      this.apps.apps.map(async ({ type, app }) => {
        if (type !== props?.type) return;
        const result = await app.dump();
        dumps.push(...(Array.isArray(result) ? result : [result]));
      }),
    );
    return dumps;
  }

  async seed(props?: {
    type?: "model" | "relation";
    seeds: ISeedResult[];
  }): Promise<ISeedResult[]> {
    const seeds: ISeedResult[] = [];
    const entries = this.apps.apps.filter(({ type }) => type === props?.type);
    if (props?.type === "relation") {
      // A relation may refer to another seeded relation, e.g. linked store offers.
      // Its transformers require the IDs produced earlier in registration order.
      for (const { app } of entries) {
        const result = await app.seed({
          ...props,
          seeds: [...props.seeds, ...seeds],
        });
        seeds.push(...(Array.isArray(result) ? result : [result]));
      }
    } else {
      const results = await Promise.all(
        entries.map(({ app }) => app.seed(props)),
      );
      for (const result of results)
        seeds.push(...(Array.isArray(result) ? result : [result]));
    }
    return seeds;
  }
}
