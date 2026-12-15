import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import type { IPublicationProductCreateInput } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publication-products";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import { bootstrap } from "../../../bootstrap";
import { Service as Proceed } from "../../startup/ecommerce/order/proceed";
import { criteria } from "./customer-work/utils";
import { walletProductRoleScope } from "./order/product-roles";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("creates independent paid audiences and applies the catalogue's price and interval", async () => {
  const { service: subject } = await bootstrap(createAppAssembly());
  const { billing, ecommerce, social } = subject.modules;
  const rollback = new Error("Rollback publication fixtures");

  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      async function author() {
        const owner = await subject.create({ data: {} });
        const identity = await subject.module.identity.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        await subject.module.subjectsToIdentities.create({
          data: { subjectId: owner.id, identityId: identity.id },
        });
        const profile = await social.profile.create({ data: {} });
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: {
            subjectId: owner.id,
            socialModuleProfileId: profile.id,
            variant: "default",
          },
        });
        return { subjectId: owner.id, profileId: profile.id };
      }

      const scope = await author();
      const otherScope = await author();
      const channel = await social.profile.create({
        data: { variant: "telegram" },
      });
      await subject.module.subjectsToSocialModuleProfiles.create({
        data: {
          subjectId: scope.subjectId,
          socialModuleProfileId: channel.id,
          variant: "default",
        },
      });
      const channelScope = {
        subjectId: scope.subjectId,
        profileId: channel.id,
      };
      const products = subject.authorPublicationProducts;
      expect(await products.list(scope)).toMatchObject({
        products: [],
        stores: [],
      });

      const store = await subject.ecommerceCatalog.mutation({
        subjectId: scope.subjectId,
        data: {
          method: "POST",
          entity: "stores",
          data: { title: { en: "Author shop" } },
        },
      });
      const currency = await billing.currency.create({
        data: {
          slug: randomUUID(),
          title: "Test currency",
          symbol: "T",
          minorUnitDigits: 2,
        },
      });
      const oneOff: IPublicationProductCreateInput = {
        requestId: randomUUID(),
        storeId: store.id,
        title: { en: "Complete guide" },
        currencyId: currency.id,
        amount: "12.50",
        type: "one_off",
      };

      await expect(
        products.create({ ...scope, profileId: otherScope.profileId }, oneOff),
      ).rejects.toThrow("Author profile is unavailable");
      await expect(products.create(otherScope, oneOff)).rejects.toThrow(
        "another owner",
      );
      await expect(
        products.create(scope, { ...oneOff, amount: "0.001" }),
      ).rejects.toThrow("cannot represent");
      await expect(
        products.create(scope, {
          ...oneOff,
          roleId: randomUUID(),
        } as typeof oneOff),
      ).rejects.toThrow("Invalid publication product");
      const permanent = await products.create(scope, oneOff);
      expect(await products.create(scope, oneOff)).toMatchObject({
        productId: permanent.productId,
        offerId: permanent.offerId,
      });
      await expect(
        products.create(scope, { ...oneOff, amount: "12.51" }),
      ).rejects.toThrow("cannot be replayed");
      const competingStore = await subject.ecommerceCatalog.mutation({
        subjectId: otherScope.subjectId,
        data: { method: "POST", entity: "stores", data: {} },
      });
      await expect(
        subject.ecommerceCatalog.createOffer({
          subjectId: otherScope.subjectId,
          data: {
            storeId: competingStore.id,
            productId: permanent.productId,
            prices: [{ currencyId: currency.id, amount: "0.01" }],
          },
        }),
      ).rejects.toThrow("original store offer");
      await expect(
        subject.ecommerceCatalog.mutation({
          subjectId: otherScope.subjectId,
          data: {
            method: "POST",
            entity: "stores-to-products",
            data: {
              storeId: competingStore.id,
              productId: permanent.productId,
              sku: randomUUID(),
            },
          },
        }),
      ).rejects.toThrow("original store offer");
      await expect(
        subject.ecommerceCatalog.mutation({
          subjectId: scope.subjectId,
          data: {
            method: "PATCH",
            entity: "products",
            recordId: permanent.productId,
            data: { type: "subscription" },
          },
        }),
      ).rejects.toThrow("identity and payment type are fixed");

      const subscription = await products.create(scope, {
        ...oneOff,
        requestId: randomUUID(),
        title: { en: "Monthly articles" },
        type: "subscription",
        interval: "month",
      });
      const list = await products.list(scope);
      expect(list.stores).toEqual([
        { id: store.id, slug: store.slug, title: { en: "Author shop" } },
      ]);
      expect(list.products.map(({ productId }) => productId).sort()).toEqual(
        [permanent.productId, subscription.productId].sort(),
      );
      await expect(
        products.resolveRole({ ...otherScope, productId: permanent.productId }),
      ).rejects.toThrow("Publication product is unavailable");
      expect((await products.list(channelScope)).products).toEqual([]);
      await expect(
        products.resolveRole({
          ...channelScope,
          productId: permanent.productId,
        }),
      ).rejects.toThrow("Publication product is unavailable");

      const roleId = await products.resolveRole({
        ...scope,
        productId: permanent.productId,
      });
      const recurringRoleId = await products.resolveRole({
        ...scope,
        productId: subscription.productId,
      });
      expect(roleId).not.toBe(recurringRoleId);
      const role = await subject.module.role.findById({ id: roleId });
      expect(role).toMatchObject({ availableOnRegistration: false });
      expect(
        await subject.module.subjectsToRoles.find(criteria({ roleId })),
      ).toEqual([]);
      expect(
        await subject.module.role.module.rolesToEcommerceModuleProducts.find(
          criteria({ roleId }),
        ),
      ).toMatchObject([
        { ecommerceModuleProductId: permanent.productId, variant: "permanent" },
      ]);
      await expect(
        ecommerce.storesToProducts.purchaseTerms(
          {
            offerId: subscription.offerId,
            currencyId: currency.id,
            quantity: 1,
          },
          true,
        ),
      ).resolves.toEqual({
        amount: 12.5,
        type: "subscription",
        interval: "month",
      });

      const wallets = ecommerce.storesToBillingModuleWallets;
      const buyerWallet = await billing.wallet.create({
        data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
      });
      const revenueWallet = await billing.wallet.create({
        data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
      });
      for (const [walletId, subjectId] of [
        [buyerWallet.id, otherScope.subjectId],
        [revenueWallet.id, scope.subjectId],
      ]) {
        await subject.module.subjectsToBillingModuleWallets.create({
          data: {
            subjectId,
            billingModuleWalletId: walletId,
            variant: "secondary",
          },
        });
        await wallets.assign({
          storeId: store.id,
          walletId,
          role: "servicing",
        });
      }
      await wallets.assign({
        storeId: store.id,
        walletId: revenueWallet.id,
        role: "revenue",
        currencyId: currency.id,
      });
      await billing.walletsToCurrencies.applyDelta(
        buyerWallet.id,
        currency.id,
        "30",
      );
      const proceed = new Proceed({
        repository: subject.repository,
        module: subject.module,
        modules: subject.modules,
        ecommerceProductCheckout: async () => {
          throw new Error("Unexpected external checkout");
        },
      });
      for (const [product, purchasedRoleId] of [
        [permanent, roleId],
        [subscription, recurringRoleId],
      ] as const) {
        const text = (value: string) => ({
          en: JSON.stringify({
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: value }] },
            ],
          }),
        });
        const article = await subject.authorPublications.create(scope, {
          requestId: randomUUID(),
          title: { en: "Author publication" },
          description: text("Introduction"),
          visibility: "private",
          productId: product.productId,
        });
        await subject.authorPublications.widget(
          { ...scope, articleId: article.id },
          {
            title: { en: "Members" },
            description: text("Paid continuation"),
            orderIndex: 0,
          },
        );
        const [placement] =
          await subject.modules.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
            article.id,
          );
        const read = () =>
          subject.blogArticlePrivateWidgets.readProtectedWidget(
            placement.websiteBuilderModuleWidgetId,
            otherScope.subjectId,
          );
        // The second purchase must remain locked even after the first one succeeds.
        await expect(read()).rejects.toThrow(/Permission|Not Found/);
        const { orderId } = await subject.ecommerceModuleOrderCreate({
          subjectId: otherScope.subjectId,
          productId: product.productId,
          offerId: product.offerId,
          quantity: 1,
          billingModuleCurrencyId: currency.id,
        });
        const payment = {
          customerId: otherScope.subjectId,
          payerWalletId: buyerWallet.id,
          currencyId: currency.id,
          orderId,
        };
        const settlement = ecommerce.order.walletSettlement;
        const quote = await settlement.prepare({
          ...payment,
          subscriptionSnapshot: () => walletProductRoleScope(subject, orderId),
        });
        expect(quote.amount).toBe("12.5");
        expect(quote.interval).toBe(product.interval);
        await subject.repository.withSubjectLock(
          { subjectId: otherScope.subjectId },
          () =>
            settlement.pay(
              {
                ...payment,
                paymentIntentId: quote.id,
                operationKey: randomUUID(),
              },
              {
                onPaid: async (id) => {
                  await proceed.fulfillPaidOrderInTransaction({
                    orderId: id,
                    subjectId: otherScope.subjectId,
                  });
                },
              },
            ),
        );
        expect(
          await subject.module.subjectsToRoles.find(
            criteria({ roleId: purchasedRoleId }),
          ),
        ).toMatchObject([
          {
            subjectId: otherScope.subjectId,
            variant: product.interval ? "default" : "permanent",
          },
        ]);
        const unlocked = await read();
        expect(unlocked?.description?.en).toContain("Paid continuation");
      }
      expect(
        await billing.walletsToCurrencies.total(revenueWallet.id, currency.id),
      ).toBe("25");

      await subject.module.role.module.rolesToEcommerceModuleProducts.create({
        data: {
          roleId,
          ecommerceModuleProductId: subscription.productId,
          variant: "default",
        },
      });
      await expect(
        products.resolveRole({ ...scope, productId: permanent.productId }),
      ).rejects.toThrow("Publication product is unavailable");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
