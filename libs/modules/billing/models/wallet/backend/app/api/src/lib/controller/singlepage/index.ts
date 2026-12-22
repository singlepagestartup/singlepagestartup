import { inject, injectable } from "inversify";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/wallet/sdk/model";
import { Service } from "../../service";

const walletPage = z.object({
  id: z.uuid(),
  before: z.uuid().optional(),
});

@injectable()
export class Controller extends RESTController<IModel> {
  constructor(@inject(DI.IService) private readonly wallet: Service) {
    super(wallet);
    this.bindHttpRoutes([
      {
        method: "GET",
        path: "/populate/:uuid",
        handler: (context) =>
          this.readWalletPage(context, (props) =>
            this.wallet.findByIdPopulate(props),
          ),
      },
      {
        method: "GET",
        path: "/statement/:uuid",
        handler: (context) =>
          this.readWalletPage(context, (props) =>
            this.wallet.findByIdStatement(props),
          ),
      },
      ...this.httpRoutes,
    ]);
  }

  private async readWalletPage<T>(
    context: Context,
    read: (props: z.infer<typeof walletPage>) => Promise<T>,
  ) {
    context.header("Cache-Control", "private, no-store");
    const result = walletPage.safeParse({
      id: context.req.param("uuid"),
      before: context.req.query("before"),
    });
    if (!result.success) {
      throw new HTTPException(422, {
        message: "Validation error. Invalid wallet or movement cursor",
      });
    }
    try {
      const data = await read(result.data);
      return context.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
