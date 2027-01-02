import { Handler as PublicationContent } from "../startup/publication-content";
import { Handler as Content } from "../startup/content";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/file-storage/models/file/backend/repository/database";
import { Context } from "hono";
import { Service } from "../../service";
import {
  RequestBodyFitsUploadLimit,
  RequireOperator,
} from "../../../../../middlewares";
import { Handler as Create } from "../startup/create";
import { Handler as CreatePrivate } from "../startup/create-private";
import { Handler as CreateFromUrl } from "../startup/create-from-url";
import { Handler as Delete } from "../startup/delete";
import { Handler as Update } from "../startup/update";
import { Handler as Generate } from "../startup/generate";
import { Handler as Metadata } from "../startup/metadata";
import { Handler as Bulk } from "../startup/bulk";
import { Handler as FindOrCreate } from "../startup/find-or-create";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.service = service;
    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/:uuid/publication-content",
        handler: (c) => new PublicationContent(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/:uuid/content",
        handler: (c) => new Content(this.service).execute(c),
      },
      {
        method: "HEAD",
        path: "/:uuid/content",
        handler: (c) => new Content(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/",
        handler: (c) => new Metadata(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/count",
        handler: this.count,
      },
      {
        method: "GET",
        path: "/:uuid",
        handler: (c) => new Metadata(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/",
        handler: this.create,
        middlewares: [new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "POST",
        path: "/bulk",
        handler: (c) => new Bulk(this.service).execute(c),
        middlewares: [new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "PATCH",
        path: "/bulk",
        handler: (c) => new Bulk(this.service).execute(c),
        middlewares: [new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "POST",
        path: "/find-or-create",
        handler: (c) => new FindOrCreate(this.service).execute(c),
        middlewares: [new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "POST",
        path: "/private",
        handler: (c) => new CreatePrivate(this.service).execute(c),
        middlewares: [
          new RequireOperator().init(),
          new RequestBodyFitsUploadLimit().init(),
        ],
      },
      {
        method: "POST",
        path: "/generate",
        handler: this.generate,
      },
      {
        method: "POST",
        path: "/create-from-url",
        handler: this.createFromUrl,
      },
      {
        method: "PATCH",
        path: "/:uuid",
        handler: this.update,
        middlewares: [new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "DELETE",
        path: "/:uuid",
        handler: this.delete,
      },
    ]);
  }

  async create(c: Context, next: any): Promise<Response> {
    return new Create(this.service).execute(c, next);
  }

  async createFromUrl(c: Context, next: any): Promise<Response> {
    return new CreateFromUrl(this.service).execute(c, next);
  }

  async update(c: Context, next: any): Promise<Response> {
    return new Update(this.service).execute(c, next);
  }

  async delete(c: Context, next: any): Promise<Response> {
    return new Delete(this.service).execute(c, next);
  }

  async generate(c: Context, next: any): Promise<Response> {
    return new Generate(this.service).execute(c, next);
  }
}
