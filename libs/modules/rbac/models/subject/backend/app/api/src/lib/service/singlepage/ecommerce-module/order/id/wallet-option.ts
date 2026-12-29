import type {
  checkoutWalletOptionsSchema,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { AvailableWallets } from "../../../../startup/billing/accounts/access/available-wallets";
import { Buyer } from "../../../../startup/billing/accounts/access/buyer";
import { WalletOrder } from "../../../billing/accounts/orders/order";

export class Service extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof checkoutWalletOptionsSchema>,
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    const options = await this.settlement.options({
      orderId: c.orderId,
      currencyId: c.currencyId,
    });
    if (!options?.settlementWalletId) return null;
    const available = await new AvailableWallets(this.subject).read(actorId);
    const sources = available.filter(
      ({ walletId, currencyId }) =>
        walletId !== options.settlementWalletId &&
        (!currencyId || currencyId === c.currencyId),
    );
    const payers = new Map(sources.map((row) => [row.walletId, row.storeId]));
    if (!payers.size) {
      return null;
    }
    const currencies =
      await this.subject.modules.billing.walletsToCurrencies.currencyIdsByWallet(
        [...payers.keys()],
      );
    const prepared: NonNullable<IWalletResults["checkoutOptions"]>["wallets"] =
      [];
    const servicing = await this.ecommerce.storesToBillingModuleWallets.current(
      {
        walletIds: [options.settlementWalletId, ...payers.keys()],
        role: "servicing",
      },
    );
    const recipient = servicing.find(
      (row) => row.walletId === options.settlementWalletId,
    );
    if (!recipient) {
      return null;
    }
    const clients = new Set(
      servicing
        .filter((row) => row.storeId === recipient.storeId)
        .map((row) => row.walletId),
    );
    const versions = await this.ecommerce.storesToProducts.bank.forStore(
      recipient.storeId,
    );
    const bankOffers = versions
      .filter(
        (v) =>
          v.baseCurrencyId === v.quoteCurrencyId &&
          v.baseCurrencyId === c.currencyId,
      )
      .map(({ offerId, sku }) => ({ offerId, sku }));
    for (const [walletId, storeId] of payers) {
      if (
        !currencies.get(walletId)?.includes(c.currencyId) ||
        !clients.has(walletId)
      ) {
        continue;
      }
      if (!c.offerId) {
        prepared.push({
          walletId,
          storeId,
          totalDebit: options.amount,
          netCredit: options.amount,
          fees: [],
          bankOffers,
        });
        continue;
      }
      if (!bankOffers.some((v) => v.offerId === c.offerId)) {
        continue;
      }
      const q = await this.settlement.preview({
        customerId: actorId,
        payerWalletId: walletId,
        orderId: c.orderId,
        currencyId: c.currencyId,
        offerId: c.offerId,
      });
      prepared.push({
        ...this.previewRow(q),
        storeId,
        bankOffers,
      });
    }
    const subscription = await this.subscriptionTerms(
      c.orderId,
      options.interval,
    );
    return {
      storeId: options.storeId,
      storeTitle: options.storeTitle,
      currencyId: options.currencyId,
      amount: options.amount,
      wallets: prepared,
      ...subscription,
    };
  }
}
