import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Payments from "../../../../service/startup/billing/accounts/orders/bank";

export class QuoteWalletTransfer extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.quoteWalletTransferSchema, (actorId, input) =>
      new Payments.QuoteWalletTransfer(this.service).execute(actorId, input),
    );
  }
}

export class ConfirmWalletTransfer extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmWalletTransferSchema,
      (actorId, input) =>
        new Payments.ConfirmWalletTransfer(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class QuoteStoreWalletTransfer extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.quoteStoreWalletTransferSchema,
      (actorId, input) =>
        new Payments.QuoteStoreWalletTransfer(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class ConfirmStoreWalletTransfer extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmStoreWalletTransferSchema,
      (actorId, input) =>
        new Payments.ConfirmStoreWalletTransfer(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class QuoteStoreWalletPayout extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.quoteStoreWalletPayoutSchema,
      (actorId, input) =>
        new Payments.QuoteStoreWalletPayout(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class ConfirmStoreWalletPayout extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmStoreWalletPayoutSchema,
      (actorId, input) =>
        new Payments.ConfirmStoreWalletPayout(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}
