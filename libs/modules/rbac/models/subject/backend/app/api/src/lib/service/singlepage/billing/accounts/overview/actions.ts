import type { IAccountWallet } from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "../access";

export class WalletActions {
  constructor(protected readonly subject: AccountServices) {}
  async populate(
    actorId: string,
    wallets: IAccountWallet[],
    storeIds: string[],
    assignments: { id: string; walletId: string }[] = [],
  ) {
    const user = "/api/rbac/subjects/" + actorId;
    const storePath = (id: string) =>
      user + "/ecommerce-module/stores/" + id + "/billing-module";
    const requests: {
      name: string;
      wallet: IAccountWallet;
      route: string;
      method: string;
    }[] = [];
    for (const wallet of wallets) {
      const scope = wallet.storeId
        ? storePath(wallet.storeId)
        : user + "/billing-module";
      const base = scope + "/wallets/" + wallet.id;
      const add = (name: string, method: string, route: string) => {
        requests.push({ name, wallet, route, method });
      };
      add("history", "GET", base + "/history");
      add("currency-policy", "PATCH", base + "/currency-policy");
      add("servicing", "POST", base + "/servicing");
      if (wallet.bank?.assignmentId) {
        add(
          "servicing-end",
          "PATCH",
          base + "/servicing/" + wallet.bank.assignmentId + "/end",
        );
      }
      add("transfer", "POST", base + "/transfers/quote");
      add("transfer-confirm", "POST", base + "/transfers/confirm");
      add("exchange", "POST", base + "/exchanges/quote");
      add("exchange-confirm", "POST", base + "/exchanges/confirm");
      if (wallet.storeId) {
        add("payout", "POST", base + "/payouts/quote");
        add("payout-confirm", "POST", base + "/payouts/confirm");
        for (const row of assignments) {
          if (row.walletId === wallet.id) {
            add(
              "end-assignment:" + row.id,
              "PATCH",
              scope + "/wallet-assignments/" + row.id + "/end",
            );
          }
        }
      }
      for (const id of storeIds) {
        add("assign:" + id, "POST", storePath(id) + "/wallet-assignments");
        const funding = base + "/store-funding/" + id;
        add("store-funding:" + id, "POST", funding + "/quote");
        add("store-funding-confirm:" + id, "POST", funding + "/confirm");
      }
    }
    const checks = await this.subject.isAuthorizedService.allowedActions(
      actorId,
      requests.map(({ route, method }) => ({ route, method, type: "HTTP" })),
    );
    for (const [index, { name, wallet }] of requests.entries()) {
      if (checks[index]) {
        wallet.actions.push(name);
        const [action, scope] = name.split(":");
        if (scope && !wallet.actions.includes(action)) {
          wallet.actions.push(action);
        }
      }
    }
  }
}
