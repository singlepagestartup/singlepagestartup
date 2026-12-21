import { inject, injectable } from "inversify";
import {
  DI,
  RESTController,
  type IParseQueryMiddlewareGeneric,
} from "@sps/shared-backend-api";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import { Service } from "../../service";

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly transaction: Service) {
    super(transaction);
    this.bindHttpRoutes([
      { method: "GET", path: "/receipts/:uuid", handler: this.receipt },
      { method: "GET", path: "/populate", handler: this.findPopulate },
      {
        method: "GET",
        path: "/populate/:uuid",
        handler: this.findByIdPopulate,
      },
      ...this.httpRoutes,
    ]);
  }

  private async findPopulate(context: Context<IParseQueryMiddlewareGeneric>) {
    context.header("Cache-Control", "private, no-store");
    try {
      const data = await this.transaction.findPopulate({
        params: context.var.parsedQuery,
      });
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async findByIdPopulate(context: Context) {
    context.header("Cache-Control", "private, no-store");
    const id = z.uuid().safeParse(context.req.param("uuid"));
    if (!id.success) {
      throw new HTTPException(422, {
        message: "Validation error. Invalid transaction ID",
      });
    }
    try {
      const data = await this.transaction.findByIdPopulate({ id: id.data });
      if (!data) {
        throw new Error("Not Found error. Billing transaction not found");
      }
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async receipt(context: Context) {
    context.header("Cache-Control", "private, no-store");
    const id = z.uuid().safeParse(context.req.param("uuid"));
    if (!id.success) {
      throw new HTTPException(422, {
        message: "Validation error. Invalid transaction ID",
      });
    }
    try {
      const data = await this.transaction.findByIdReceipt({ id: id.data });
      if (!data) {
        throw new Error("Not Found error. Billing transaction not found");
      }
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
