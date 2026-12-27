import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Accounts from "../../../../service/startup/billing/accounts";

export class StoreWalletAssignments extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.storeWalletAssignmentsSchema,
      (actorId, input) =>
        new Accounts.StoreWalletAssignments(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class CreateStoreRevenueAccount extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.createStoreRevenueAccountSchema,
      (actorId, input) =>
        new Accounts.CreateStoreRevenueAccount(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class AssignStoreWallet extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.assignStoreWalletSchema, (actorId, input) =>
      new Accounts.AssignStoreWallet(this.service).execute(actorId, input),
    );
  }
}

export class EndStoreWalletAssignment extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.endStoreWalletAssignmentSchema,
      (actorId, input) =>
        new Accounts.EndStoreWalletAssignment(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class PublishOfferPrice extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.publishOfferPriceSchema, (actorId, input) =>
      new Accounts.PublishOfferPrice(this.service).execute(actorId, input),
    );
  }
}

export class OfferPriceHistory extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.offerPriceHistorySchema, (actorId, input) =>
      new Accounts.OfferPriceHistory(this.service).execute(actorId, input),
    );
  }
}
