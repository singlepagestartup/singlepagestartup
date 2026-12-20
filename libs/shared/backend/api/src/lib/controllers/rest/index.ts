import "reflect-metadata";
import { Context } from "hono";
import { inject, injectable } from "inversify";
import {
  FindHandler,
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
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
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
      !c.get(RBAC_PRIVILEGED_CONTEXT_KEY)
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

    for (const route of routes) {
      const handler = route.handler.bind(this);

      this.httpRoutes.push({
        ...route,
        handler,
      });
    }
  }

  /** Keep existing custom routes and grant the missing standard operations to administrators. */
  protected administrativeHttpRoutes(
    routes: IController<DTO>["httpRoutes"],
    administrativeWrites?: IService<DTO>,
    includeAdministrativeReads = false,
  ) {
    const defaults = administrativeWrites
      ? [
          ...this.httpRoutes.filter(
            (route) => route.method === "GET" && !includeAdministrativeReads,
          ),
          ...new Controller(administrativeWrites).httpRoutes.filter(
            (route) => includeAdministrativeReads || route.method !== "GET",
          ),
        ]
      : this.httpRoutes;
    const additional = defaults
      .filter(
        (route) =>
          !routes.some(
            (custom) =>
              custom.method === route.method && custom.path === route.path,
          ),
      )
      .map((route) => ({ ...route, administratorOnly: true }));
    const merged = [...routes, ...additional];
    return [
      ...merged.filter((route) => route.path !== "/:uuid"),
      ...merged.filter((route) => route.path === "/:uuid"),
    ];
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
