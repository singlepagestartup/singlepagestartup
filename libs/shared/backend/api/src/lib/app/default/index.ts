import "reflect-metadata";
import { Env, Hono } from "hono";
import { type IController } from "../../controllers";
import { type IExceptionFilter } from "../../filters";
import { inject, injectable } from "inversify";
import { DI } from "../../di/constants";
import { ISeedResult, type IConfiguration } from "../../configuration";
import { ParseQueryMiddleware, LoggerMiddleware } from "../../middleware";

import type { IApp, IAppRouteDescription } from "./interface";
export type { IApp, IAppRouteDescription } from "./interface";

@injectable()
export class App<SCHEMA extends Record<string, unknown>> implements IApp<
  Env,
  SCHEMA
> {
  hono: Hono<Env>;
  controller: IController<SCHEMA>;
  exceptionFilter: IExceptionFilter;
  configuration: IConfiguration;

  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IController) controller: IController<SCHEMA>,
    @inject(DI.IConfiguration) configuration: IConfiguration,
  ) {
    this.hono = new Hono<Env>();
    this.exceptionFilter = exceptionFilter;
    this.controller = controller;
    this.configuration = configuration;
  }

  describeRoutes(): IAppRouteDescription[] {
    const resource = this.controller.describe?.();
    return resource ? [{ route: "", resource }] : [];
  }

  public async init() {
    this.hono.onError(this.exceptionFilter.catch.bind(this.exceptionFilter));
    this.hono.use(new ParseQueryMiddleware().init());
    this.hono.use("*", new LoggerMiddleware().init());
    this.useRoutes();
  }

  async dump() {
    const dumpResult = await this.controller.service.dump();

    return dumpResult;
  }

  async seed(props?: { seeds: ISeedResult[] }): Promise<ISeedResult> {
    const seedResult = await this.controller.service.seed(props);

    return seedResult;
  }

  useRoutes() {
    const routes = this.controller.httpRoutes;
    for (const { method, path, middlewares = [], handler } of routes) {
      const [first, ...rest] = [...middlewares, handler];
      this.hono.on(method, path, first, ...rest);
    }
  }
}
