import { inject, injectable } from "inversify";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/wallet/sdk/model";
import { Service } from "../../service";

const adminRecord = z.object({
  id: z.uuid(),
  before: z.uuid().optional(),
});

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly wallet: Service) {
    super(wallet);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        { method: "GET", path: "/admin-records", handler: this.find },
        {
          method: "GET",
          path: "/admin-records/:id",
          handler: (context) => this.adminRecord(context),
        },
      ]),
    );
  }

  private async adminRecord(context: Context) {
    const result = adminRecord.safeParse({
      id: context.req.param("id"),
      before: context.req.query("before"),
    });
    if (!result.success) {
      throw new HTTPException(422, {
        message: "Validation error. Invalid wallet or movement cursor",
      });
    }
    try {
      const data = await this.wallet.adminRecord(
        result.data.id,
        result.data.before,
      );
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
