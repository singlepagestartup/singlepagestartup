import "reflect-metadata";
import { Context } from "hono";
import { inject, injectable } from "inversify";
import {
  FindHandler,
  PopulateHandler,
  CountHandler,
  FindByIdHandler,
  CreateHandler,
  UpdateHandler,
  DeleteHandler,
  FindOrCreateHandler,
  BulkCreateHandler,
  BulkUpdateHandler,
} from "./handler";
import { type IService } from "../../service";
import { DI } from "../../di/constants";
import type { IController } from "../interface";
import { authorization } from "@sps/backend-utils";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import type { IFilter } from "../../query-builder/filters";

@injectable()
export class Controller<
  DTO extends Record<string, unknown>,
> implements IController<DTO> {
  service: IService<DTO>;
  httpRoutes: IController<DTO>["httpRoutes"] = [];
  telegramRoutes: IController<DTO>["telegramRoutes"];
  telegramConversations: IController<DTO>["telegramConversations"];
  protected nonOperatorReadFilters: IFilter[] = [];

  constructor(@inject(DI.IService) service: IService<DTO>) {
    this.service = service;
    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/",
        handler: this.find,
      },
      {
        method: "GET",
        path: "/count",
        handler: this.count,
      },
      {
        method: "GET",
        path: "/:uuid",
        handler: this.findById,
      },
      {
        method: "POST",
        path: "/",
        handler: this.create,
      },
      {
        method: "POST",
        path: "/bulk",
        handler: this.bulkCreate,
      },
      {
        method: "PATCH",
        path: "/bulk",
        handler: this.bulkUpdate,
      },
      {
        method: "POST",
        path: "/find-or-create",
        handler: this.findOrCreate,
      },
      {
        method: "PATCH",
        path: "/:uuid",
        handler: this.update,
      },
      {
        method: "DELETE",
        path: "/:uuid",
        handler: this.delete,
      },
    ]);
  }

  describe() {
    return this.service.describe?.();
  }

  public async find(c: Context, next: any): Promise<Response> {
    const handler = new FindHandler<Context, DTO>(this.service);
    this.restrictRegistryQuery(c);
    return handler.execute(c, next);
  }

  public async populate(c: Context): Promise<Response> {
    const handler = new PopulateHandler(this.service);
    return handler.execute(c);
  }

  public async count(c: Context, next: any): Promise<Response> {
    const handler = new CountHandler<Context, DTO>(this.service);
    this.restrictRegistryQuery(c);
    return handler.execute(c, next);
  }

  public async findById(c: Context, next: any): Promise<Response> {
    const handler = new FindByIdHandler<Context, DTO>(this.service);
    return handler.execute(c, next, this.registryReadFilters(c));
  }

  private registryReadFilters(c: Context) {
    if (
      this.nonOperatorReadFilters.length &&
      (!RBAC_SECRET_KEY || authorization(c) !== RBAC_SECRET_KEY)
    ) {
      return this.nonOperatorReadFilters;
    }
    return [];
  }

  private restrictRegistryQuery(c: Context) {
    const required = this.registryReadFilters(c);
    if (!required.length) {
      return;
    }
    const query = c.get("parsedQuery");
    c.set("parsedQuery", {
      ...query,
      filters: {
        ...query?.filters,
        and: [...(query?.filters?.and ?? []), ...required],
      },
    });
  }

  public async create(c: Context, next: any): Promise<Response> {
    const handler = new CreateHandler<Context, DTO>(this.service);
    return handler.execute(c, next);
  }

  public async findOrCreate(c: Context, next: any): Promise<Response> {
    const handler = new FindOrCreateHandler<Context, DTO>(this.service);
    return handler.execute(c, next);
  }

  async bulkCreate(c: Context, next: any): Promise<Response> {
    return new BulkCreateHandler(this.service).execute(c, next);
  }

  async bulkUpdate(c: Context, next: any): Promise<Response> {
    return new BulkUpdateHandler(this.service).execute(c, next);
  }

  public async update(c: Context, next: any): Promise<Response> {
    const handler = new UpdateHandler<Context, DTO>(this.service);
    return handler.execute(c, next);
  }

  public async delete(c: Context, next: any): Promise<Response> {
    const handler = new DeleteHandler<Context, DTO>(this.service);
    return handler.execute(c, next);
  }

  protected bindHttpRoutes(routes: IController<DTO>["httpRoutes"]) {
    this.httpRoutes = [];

    // Controllers can replace the default collection routes or expose only administrative reads.
    const hasCollection = routes.some(
      (route) => route.method === "GET" && route.path === "/",
    );
    const hasPopulate = routes.some(
      (route) => route.method === "GET" && route.path === "/populate",
    );
    if (hasCollection && !hasPopulate) {
      this.httpRoutes.push({
        method: "GET",
        path: "/populate",
        handler: this.populate.bind(this),
      });
    }

    for (const route of routes) {
      const handler = route.handler.bind(this);

      this.httpRoutes.push({
        ...route,
        handler,
      });
    }
  }

  protected bindTelegramRoutes(routes: IController<DTO>["telegramRoutes"]) {
    this.telegramRoutes = [];

    for (const route of routes) {
      const { handler } = route;
      const boundHandler =
        typeof handler === "function" ? handler.bind(this) : handler;
      this.telegramRoutes.push({
        ...route,
        handler: boundHandler,
      });
    }
  }

  protected bindTelegramConversations(
    routes: IController<DTO>["telegramConversations"],
  ) {
    this.telegramConversations = [];

    for (const route of routes) {
      const handler = route.handler.bind(this);
      this.telegramConversations.push({
        ...route,
        handler,
      });
    }
  }
}
