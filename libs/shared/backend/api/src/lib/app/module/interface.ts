import type { IService } from "../../service";
import type { Env } from "hono";
import type { IApp as IDefaultApp } from "../default/interface";
import type { IContentModule } from "@sps/shared-frontend-api";
import type { IRoute } from "../../controllers/interface";

export interface IMountedApiModule extends Pick<
  IDefaultApp,
  "hono" | "describeRoutes" | "publicSlugIds"
> {
  configureRouting?(
    modules: Record<
      string,
      Pick<IDefaultApp, "describeRoutes" | "publicSlugIds">
    >,
    contentRegistries?: Readonly<Record<string, IContentModule>>,
  ): void;
}

export interface IModuleAppEntry {
  type: "model" | "relation";
  route: string;
  app: IModuleChildApp;
}

export interface IModuleChildApp extends Pick<
  IDefaultApp,
  "hono" | "describeRoutes" | "publicSlugIds" | "dump" | "seed"
> {
  controller?: {
    service: Pick<IService<Record<string, unknown>>, "repository" | "find">;
    httpRoutes?: IRoute[];
  };
  prepare?(): Promise<IModuleChildApp>;
}

export interface IModuleApps {
  apps: IModuleAppEntry[];
}

export interface IApp<
  APPS extends IModuleApps = IModuleApps,
  ENV extends Env = Env,
> extends IDefaultApp<ENV> {
  apps: APPS;
}
