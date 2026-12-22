import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { workAccounts } from "../../../test-utils/work-accounts";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("credits the selected store payout wallet once from the signed-in owner's USD wallet", async () => {
  const rollback = new Error("Roll back the store transfer fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const subject = createService(createScenarioAssembly());
      const { ecommerce, billing } = subject.modules;
      const owner = await subject.create({ data: {} });
      const identity = await subject.module.identity.create({
        data: { email: randomUUID() + "@example.test" },
      });
      await subject.module.subjectsToIdentities.create({
        data: { subjectId: owner.id, identityId: identity.id },
      });
      const token = await signJwt(
        { subjectId: owner.id, type: "access", lifetimeInSeconds: 300 },
        RBAC_JWT_SECRET!,
      );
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
      const source = await open(owner.id);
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

      const accounts = subject.walletAccounts;
      const read = () =>
        accounts.execute(owner.id, token, {
          operation: "storeWallets",
          storeId: store.id,
        });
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

      const createQuote = async () => {
        const quote = await accounts.execute(owner.id, token, {
          operation: "quote",
          kind: "transfer",
          fundingStoreId: store.id,
          walletId: source,
          recipientWalletId: storeWallet,
          currencyId: usd.id,
          targetCurrencyId: usd.id,
          offerId: offer.id,
          mode: "credit",
          quantity: "1.00000001",
          purpose: "Fund the store wallet",
        });
        if (
          !quote ||
          !("id" in quote) ||
          typeof quote.id !== "string" ||
          !("credit" in quote)
        ) {
          throw new Error("Expected a transfer quote");
        }
        return quote;
      };
      const quote = await createQuote();
      const pendingQuote = await createQuote();
      expect(quote.credit).toMatchObject({
        currencyId: usd.id,
        amount: "1.00000001",
      });
      const confirm = {
        operation: "confirm",
        walletId: source,
        quoteId: quote.id,
        operationKey: randomUUID(),
      } as const;
      const receipt = await accounts.execute(owner.id, token, confirm);
      expect(receipt).toHaveProperty("receiptId");
      await expect(accounts.execute(owner.id, token, confirm)).resolves.toEqual(
        receipt,
      );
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
        accounts.execute(owner.id, token, {
          ...confirm,
          quoteId: pendingQuote.id,
          operationKey: randomUUID(),
        }),
      ).rejects.toThrow(/assignment|destination|settlement wallet/i);
      await expect(accounts.execute(owner.id, token, confirm)).resolves.toEqual(
        receipt,
      );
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
