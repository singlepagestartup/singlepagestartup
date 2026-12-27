import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Payments from "../../../../service/startup/billing/accounts/orders";

export class PrepareWalletPayment extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.prepareWalletPaymentSchema, (actorId, input) =>
      new Payments.PrepareWalletPayment(
        this.service,
        this.service.ecommerceOrderProceedService,
      ).execute(actorId, input),
    );
  }
}

export class ConfirmWalletPayment extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.confirmWalletPaymentSchema, (actorId, input) =>
      new Payments.ConfirmWalletPayment(
        this.service,
        this.service.ecommerceOrderProceedService,
      ).execute(actorId, input),
    );
  }
}

export class PrepareStoreWalletPayment extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.prepareStoreWalletPaymentSchema,
      (actorId, input) =>
        new Payments.PrepareStoreWalletPayment(
          this.service,
          this.service.ecommerceOrderProceedService,
        ).execute(actorId, input),
    );
  }
}

export class ConfirmStoreWalletPayment extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.confirmStoreWalletPaymentSchema,
      (actorId, input) =>
        new Payments.ConfirmStoreWalletPayment(
          this.service,
          this.service.ecommerceOrderProceedService,
        ).execute(actorId, input),
    );
  }
}
