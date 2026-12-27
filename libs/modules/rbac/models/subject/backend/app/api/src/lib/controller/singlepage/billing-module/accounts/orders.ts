import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Payments from "../../../../service/startup/billing/accounts/orders";

export class CheckoutWalletOptions extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.checkoutWalletOptionsSchema,
      (actorId, input) =>
        new Payments.CheckoutWalletOptions(
          this.service,
          this.service.ecommerceOrderProceedService,
        ).execute(actorId, input),
    );
  }
}

export class CancelSubscriptionRenewal extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.cancelSubscriptionRenewalSchema,
      (actorId, input) =>
        new Payments.CancelSubscriptionRenewal(
          this.service,
          this.service.ecommerceOrderProceedService,
        ).execute(actorId, input),
    );
  }
}

export class OrderPayments extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.orderPaymentsSchema, (actorId, input) =>
      new Payments.OrderPayments(
        this.service,
        this.service.ecommerceOrderProceedService,
      ).execute(actorId, input),
    );
  }
}

export class StoreOrderPayments extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.storeOrderPaymentsSchema, (actorId, input) =>
      new Payments.StoreOrderPayments(
        this.service,
        this.service.ecommerceOrderProceedService,
      ).execute(actorId, input),
    );
  }
}

export class AllocateOrderPayout extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.allocateOrderPayoutSchema, (actorId, input) =>
      new Payments.AllocateOrderPayout(
        this.service,
        this.service.ecommerceOrderProceedService,
      ).execute(actorId, input),
    );
  }
}

export class RecordOrderWorkExpense extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.recordOrderWorkExpenseSchema,
      (actorId, input) =>
        new Payments.RecordOrderWorkExpense(
          this.service,
          this.service.ecommerceOrderProceedService,
        ).execute(actorId, input),
    );
  }
}
