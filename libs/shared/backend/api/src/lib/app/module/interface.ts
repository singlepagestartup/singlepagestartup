import type { Env } from "hono";
import type { IApp as IDefaultApp } from "../default/interface";
import type { IContentModule } from "@sps/shared-frontend-api";

export interface IMountedApiModule extends Pick<
  IDefaultApp,
  "hono" | "describeRoutes"
> {
  configureRouting?(
    modules: Record<string, Pick<IDefaultApp, "describeRoutes">>,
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
  "hono" | "describeRoutes" | "dump" | "seed"
> {
  prepare?(route?: string): Promise<IModuleChildApp>;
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
