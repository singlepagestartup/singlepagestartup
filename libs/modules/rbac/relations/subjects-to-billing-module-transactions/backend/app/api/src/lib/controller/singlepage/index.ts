import "reflect-metadata";
import { inject, injectable } from "inversify";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  DI,
  RESTController,
  withRecordReadScope,
  type IParseQueryMiddlewareGeneric,
} from "@sps/shared-backend-api";
import {
  route,
  type IModel,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly relation: Service) {
    super(relation);
    this.bindHttpRoutes([
      { method: "GET", path: "/participants", handler: this.participants },
      ...this.httpRoutes,
    ]);
  }

  private async participants(context: Context<IParseQueryMiddlewareGeneric>) {
    context.header("Cache-Control", "private, no-store");
    context.header("Vary", "Authorization, Cookie");
    context.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      const data = await withRecordReadScope(
        route,
        context,
        () =>
          this.relation.findParticipants({ params: context.var.parsedQuery }),
        true,
        this.relation.repository.appAssembly,
      );
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
