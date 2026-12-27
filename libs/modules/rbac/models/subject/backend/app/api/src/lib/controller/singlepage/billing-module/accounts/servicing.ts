import type { Context } from "hono";
import { WalletRequest } from "./request";
import * as Input from "@sps/rbac/models/subject/sdk/model";
import * as Accounts from "../../../../service/startup/billing/accounts";

export class StartWalletServicing extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.startWalletServicingSchema, (actorId, input) =>
      new Accounts.StartWalletServicing(this.service).execute(actorId, input),
    );
  }
}

export class EndWalletServicing extends WalletRequest {
  execute(c: Context) {
    return this.respond(c, Input.endWalletServicingSchema, (actorId, input) =>
      new Accounts.EndWalletServicing(this.service).execute(actorId, input),
    );
  }
}

export class StartStoreWalletServicing extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.startStoreWalletServicingSchema,
      (actorId, input) =>
        new Accounts.StartStoreWalletServicing(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}

export class EndStoreWalletServicing extends WalletRequest {
  execute(c: Context) {
    return this.respond(
      c,
      Input.endStoreWalletServicingSchema,
      (actorId, input) =>
        new Accounts.EndStoreWalletServicing(this.service).execute(
          actorId,
          input,
        ),
    );
  }
}
