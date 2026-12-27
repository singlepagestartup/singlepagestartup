import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Payments from "../../../../service/startup/billing/accounts/orders/bank";

export class QuoteWalletExchange extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.quoteWalletExchangeSchema, (actorId, input) =>
      new Payments.QuoteWalletExchange(this.service).execute(actorId, input),
    );
  }
}

export class ConfirmWalletExchange extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmWalletExchangeSchema,
      (actorId, input) =>
        new Payments.ConfirmWalletExchange(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class QuoteStoreWalletExchange extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.quoteStoreWalletExchangeSchema,
      (actorId, input) =>
        new Payments.QuoteStoreWalletExchange(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class ConfirmStoreWalletExchange extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmStoreWalletExchangeSchema,
      (actorId, input) =>
        new Payments.ConfirmStoreWalletExchange(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}
