import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Payments from "../../../../service/startup/billing/accounts/orders/bank";

export class QuoteWalletFunding extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.quoteWalletFundingSchema, (actorId, input) =>
      new Payments.QuoteWalletFunding(this.service).execute(actorId, input),
    );
  }
}

export class ConfirmWalletFunding extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.confirmWalletFundingSchema, (actorId, input) =>
      new Payments.ConfirmWalletFunding(this.service).execute(actorId, input),
    );
  }
}

export class QuoteStoreWalletFunding extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.quoteStoreWalletFundingSchema,
      (actorId, input) =>
        new Payments.QuoteStoreWalletFunding(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class ConfirmStoreWalletFunding extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmStoreWalletFundingSchema,
      (actorId, input) =>
        new Payments.ConfirmStoreWalletFunding(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}
