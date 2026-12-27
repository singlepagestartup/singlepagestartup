import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";
import * as Accounts from "../../../../service/startup/billing/accounts";

export class Wallets extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, z.strictObject({}), (actorId) =>
      new Accounts.Wallets(this.service).execute(actorId),
    );
  }
}

export class CreateWallet extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.createWalletSchema, (actorId, input) =>
      new Accounts.CreateWallet(this.service).execute(actorId, input),
    );
  }
}

export class StoreWallets extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.storeWalletsSchema, (actorId, input) =>
      new Accounts.StoreWallets(this.service).execute(actorId, input),
    );
  }
}

export class Wallet extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.walletSchema, (actorId, input) =>
      new Accounts.Wallet(this.service).execute(actorId, input),
    );
  }
}

export class WalletHistory extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.walletHistorySchema, (actorId, input) =>
      new Accounts.WalletHistory(this.service).execute(actorId, input),
    );
  }
}

export class UpdateWalletCurrencyPolicy extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.updateWalletCurrencyPolicySchema,
      (actorId, input) =>
        new Accounts.UpdateWalletCurrencyPolicy(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class StoreWallet extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.storeWalletSchema, (actorId, input) =>
      new Accounts.StoreWallet(this.service).execute(actorId, input),
    );
  }
}

export class StoreWalletHistory extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.storeWalletHistorySchema, (actorId, input) =>
      new Accounts.StoreWalletHistory(this.service).execute(actorId, input),
    );
  }
}

export class UpdateStoreWalletCurrencyPolicy extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.updateStoreWalletCurrencyPolicySchema,
      (actorId, input) =>
        new Accounts.UpdateStoreWalletCurrencyPolicy(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}
