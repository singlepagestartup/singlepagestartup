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
  DeletedRecordHandler,
  FindOrCreateHandler,
  BulkCreateHandler,
  BulkUpdateHandler,
} from "./handler";
import { type IService } from "../../service";
import { DI } from "../../di/constants";
import type { IController } from "../interface";

interface IRecordServiceProvider<
  DTO extends Record<string, unknown>,
> extends IService<DTO> {
  records?: () => IService<DTO>;
}

@injectable()
export class Controller<
  DTO extends Record<string, unknown>,
> implements IController<DTO> {
  service: IService<DTO>;
  httpRoutes: IController<DTO>["httpRoutes"] = [];
  telegramRoutes: IController<DTO>["telegramRoutes"];
  telegramConversations: IController<DTO>["telegramConversations"];
  protected readonly recordService: IService<DTO>;

  constructor(@inject(DI.IService) service: IRecordServiceProvider<DTO>) {
    this.service = service;
    this.recordService = service.records?.() ?? service;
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
    const handler = new FindHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  public async count(c: Context, next: any): Promise<Response> {
    const handler = new CountHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  public async findById(c: Context, next: any): Promise<Response> {
    const handler = new FindByIdHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  public async create(c: Context, next: any): Promise<Response> {
    const handler = new CreateHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  public async findOrCreate(c: Context, next: any): Promise<Response> {
    const handler = new FindOrCreateHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  async bulkCreate(c: Context, next: any): Promise<Response> {
    return new BulkCreateHandler(this.recordService).execute(c, next);
  }

  async bulkUpdate(c: Context, next: any): Promise<Response> {
    return new BulkUpdateHandler(this.recordService).execute(c, next);
  }

  public async update(c: Context, next: any): Promise<Response> {
    const handler = new UpdateHandler<Context, DTO>(this.recordService);
    return handler.execute(c, next);
  }

  public async delete(c: Context, _next: any): Promise<Response> {
    const handler = new DeleteHandler<Context, DTO>(this.recordService);
    return handler.execute(c);
  }

  public async deleteCascade(c: Context): Promise<Response> {
    const handler = new DeleteHandler<Context, DTO>(this.recordService);
    return handler.execute(c, { cascade: true });
  }

  public async restore(c: Context): Promise<Response> {
    return new DeletedRecordHandler(this.recordService, "restore").execute(c);
  }

  public async destroy(c: Context): Promise<Response> {
    return new DeletedRecordHandler(this.recordService, "destroy").execute(c);
  }

  protected bindHttpRoutes(routes: IController<DTO>["httpRoutes"]) {
    this.httpRoutes = [];

    // Reuse each resource's handlers and middleware, including private file
    // projections. Register static paths before /:uuid and never widen the
    // operations exposed by a custom or read-only controller.
    const all: IController<DTO>["httpRoutes"] = [];
    const add = (
      source: "/" | "/count" | "/:uuid",
      method: "GET" | "POST" | "DELETE",
      path: string,
      handler?: typeof this.restore,
    ) => {
      const original = routes.find(
        (item) =>
          item.path === source &&
          item.method === (method === "GET" ? "GET" : "DELETE"),
      );
      if (
        !original ||
        routes.some((item) => item.method === method && item.path === path)
      )
        return;
      all.push({
        ...original,
        method,
        path,
        handler: handler ?? original.handler,
      });
    };
    add("/", "GET", "/trash");
    add("/count", "GET", "/trash/count");
    add("/:uuid", "GET", "/trash/:uuid");
    add("/:uuid", "POST", "/trash/:uuid/restore", this.restore);
    add("/:uuid", "DELETE", "/trash/:uuid", this.destroy);
    add("/:uuid", "DELETE", "/cascade/:uuid", this.deleteCascade);
    all.push(...routes);
    for (const route of all) {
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
