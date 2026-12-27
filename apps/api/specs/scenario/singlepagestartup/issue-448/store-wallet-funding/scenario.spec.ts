/**
 * BDD Scenario: a customer funds a settlement account from a personal wallet.
 * Given a transfer offer and two pending quotes for the same store
 * When the customer confirms one quote twice and the store changes accounts
 * Then the bank returns the accepted receipt once and refuses the other quote.
 */
import { randomUUID } from "node:crypto";
import { walletSessions } from "../../../test-utils/wallet-session";
import type { IAccountQuote } from "@sps/rbac/models/subject/sdk/model";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { workAccounts } from "../../../test-utils/work-accounts";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("credits the selected store payout wallet once from the non-owner's USD wallet", async () => {
  const rollback = new Error("Roll back the store transfer fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const { subject, session } = await walletSessions();
      const { ecommerce, billing } = subject.modules;
      const owner = await session();
      const store = await ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      await subject.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      const { open, usd, storeWallet, bank } = await workAccounts(
        subject,
        store.id,
        owner.id,
      );
      const sender = await session();
      const source = await open(sender.id);
      expect(
        (await sender.request(sender.store(store.id) + "/wallets")).status,
      ).toBe(403);
      await billing.walletsToCurrencies.applyDelta(source, usd.id, "3");
      const product = await ecommerce.product.create({
        data: { kind: "service", type: "one_off", slug: randomUUID() },
      });
      const offer = await ecommerce.storesToProducts.create({
        data: {
          storeId: bank.id,
          productId: product.id,
          sku: randomUUID(),
          settings: { standalone: true },
        },
      });
      await ecommerce.storesToProducts.bank.publish({
        storeId: bank.id,
        offerId: offer.id,
        currencyId: usd.id,
        fees: [],
        quoteSeconds: 60,
      });

      const read = () => owner.read(owner.store(store.id) + "/wallets");
      await expect(read()).resolves.toEqual([
        expect.objectContaining({
          id: storeWallet,
          balances: [
            expect.objectContaining({
              currencyId: usd.id,
              available: "0",
              acceptsTransfers: true,
              roles: expect.arrayContaining(["revenue", "work-funding"]),
            }),
          ],
        }),
      ]);

      const funding =
        sender.wallets + "/" + source + "/store-funding/" + store.id;
      const createQuote = () =>
        sender.read<IAccountQuote>(funding + "/quote", "POST", {
          recipientWalletId: storeWallet,
          currencyId: usd.id,
          targetCurrencyId: usd.id,
          offerId: offer.id,
          mode: "credit",
          quantity: "1.00000001",
          purpose: "Fund the store wallet",
        });
      const quote = await createQuote();
      const pendingQuote = await createQuote();
      expect(quote.credit).toMatchObject({
        currencyId: usd.id,
        amount: "1.00000001",
      });
      const confirm = {
        quoteId: quote.id,
        operationKey: randomUUID(),
      } as const;
      const receipt = await sender.read(funding + "/confirm", "POST", confirm);
      expect(receipt).toHaveProperty("receiptId");
      await expect(
        sender.read(funding + "/confirm", "POST", confirm),
      ).resolves.toEqual(receipt);
      await expect(read()).resolves.toEqual([
        expect.objectContaining({
          id: storeWallet,
          balances: [
            expect.objectContaining({
              currencyId: usd.id,
              available: "1.00000001",
              held: "0",
            }),
          ],
        }),
      ]);
      const replacement = await open(owner.id);
      for (const role of ["work-funding", "revenue"] as const) {
        await ecommerce.storesToBillingModuleWallets.assign({
          storeId: store.id,
          walletId: replacement,
          role,
          currencyId: usd.id,
        });
      }
      await expect(
        sender.read(funding + "/confirm", "POST", {
          ...confirm,
          quoteId: pendingQuote.id,
          operationKey: randomUUID(),
        }),
      ).rejects.toThrow(/assignment|destination|settlement wallet/i);
      await expect(
        sender.read(funding + "/confirm", "POST", confirm),
      ).resolves.toEqual(receipt);
      expect(
        (await billing.transaction.availableBalance(replacement, usd.id))
          .available,
      ).toBe("0");
      expect(
        (await billing.transaction.availableBalance(source, usd.id)).available,
      ).toBe("1.99999999");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
