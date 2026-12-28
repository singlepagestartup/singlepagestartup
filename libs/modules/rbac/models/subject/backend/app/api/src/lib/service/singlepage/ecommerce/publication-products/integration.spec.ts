/**
 * BDD Suite: Publication access products.
 * Given: an author with several stores, physical goods, downloads and subscriptions.
 * When: the author links store products to articles and a buyer pays for one.
 * Then: the catalogue sets the price and interval and the purchase unlocks only the selected material.
 */
import { Service as CreateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/create";
import { Service as CreateOffer } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/offer/create";
import { Service as UpdateProduct } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/product/update";
import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { App as RbacApp } from "@sps/rbac/backend/app/api/src/lib/app";
import type { IPublicationProductCreateInput } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publication-products";
import {
  createAppAssembly,
  ExceptionFilter,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { createService } from "../../../../bootstrap";
import { Service as Proceed } from "../../../startup/ecommerce/order/proceed";
import { criteria } from "../customer-work/utils";
import { walletProductRoleScope } from "../order/product-roles";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("creates independent paid audiences and applies the catalogue's price and interval", async () => {
  const assembly = createAppAssembly();
  const subject = createService(assembly);
  subject.configureRoleRevocation();
  new RbacApp(new ExceptionFilter(), assembly).configureRecordAccess();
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
      const value = await signJwt(
        {
          subjectId: otherScope.subjectId,
          type: "access",
          lifetimeInSeconds: 300,
        },
        RBAC_JWT_SECRET!,
      );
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

      const store = await new CreateStore(subject).execute({
        subjectId: scope.subjectId,
        data: { title: { en: "Author shop" } },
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
      const competingStore = await new CreateStore(subject).execute({
        subjectId: otherScope.subjectId,
        data: {},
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
        new CreateOffer(subject).execute({
          subjectId: otherScope.subjectId,
          storeId: competingStore.id,
          data: { productId: permanent.productId, sku: randomUUID() },
        }),
      ).rejects.toThrow("original store offer");
      await expect(
        new UpdateProduct(subject).execute({
          subjectId: scope.subjectId,
          productId: permanent.productId,
          data: { type: "subscription" },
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
      const secondStore = await new CreateStore(subject).execute({
        subjectId: scope.subjectId,
        data: { title: { en: "Books" } },
      });
      const prices = [{ currencyId: currency.id, amount: "12.50" }];
      const book = await subject.ecommerceCatalog.createOffer({
        subjectId: scope.subjectId,
        data: {
          storeId: secondStore.id,
          product: {
            title: { en: "Printed book" },
            kind: "physical",
            type: "one_off",
          },
          prices,
          formula: "unit_price * quantity",
        },
      });
      const download = await subject.ecommerceCatalog.createOffer({
        subjectId: scope.subjectId,
        data: {
          storeId: store.id,
          product: {
            title: { en: "Download" },
            kind: "digital",
            type: "one_off",
          },
          prices,
          formula: "unit_price * quantity",
        },
      });
      await expect(
        subject.ecommerceCatalog.createOffer({
          subjectId: scope.subjectId,
          data: {
            storeId: secondStore.id,
            productId: download.product.id,
            prices,
          },
        }),
      ).rejects.toThrow("Conflict error.");
      const pass = await subject.ecommerceCatalog.createOffer({
        subjectId: scope.subjectId,
        data: {
          storeId: store.id,
          product: {
            title: { en: "Book club" },
            kind: "digital",
            type: "subscription",
          },
          prices,
          formula: "unit_price * quantity",
        },
      });
      await subject.ecommerceCatalog.createProductInterval(
        pass.product.id,
        "month",
      );
      const channelProducts = await products.list(channelScope);
      expect(channelProducts.products).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            productId: book.product.id,
            storeId: secondStore.id,
          }),
          expect.objectContaining({
            productId: download.product.id,
            storeId: store.id,
          }),
          expect.objectContaining({ productId: permanent.productId }),
        ]),
      );
      expect(
        channelProducts.products.filter(
          ({ productId }) => productId === download.product.id,
        ),
      ).toHaveLength(1);
      const adminScope = await author();
      const [existingAdmin] = await subject.module.role.find(
        criteria({ slug: "admin" }),
      );
      const admin =
        existingAdmin ??
        (await subject.module.role.create({
          data: {
            slug: "admin",
            title: "Administrator",
            availableOnRegistration: false,
          },
        }));
      await subject.module.subjectsToRoles.create({
        data: { subjectId: adminScope.subjectId, roleId: admin.id },
      });
      const adminCatalog = await products.list(adminScope);
      expect(adminCatalog).toMatchObject({ stores: [], products: [] });
      const productRoles =
        subject.module.role.module.rolesToEcommerceModuleProducts;
      const bookRoles = () =>
        productRoles.find(
          criteria({ ecommerceModuleProductId: book.product.id }),
        );
      expect(await bookRoles()).toEqual([]);
      const linked = {
        title: { en: "Bonus chapter" },
        description: { en: "" },
        visibility: "private" as const,
        productIds: [book.product.id, download.product.id, pass.product.id],
      };
      await expect(
        subject.authorPublications.create(otherScope, {
          ...linked,
          requestId: randomUUID(),
        }),
      ).rejects.toThrow("Publication product is unavailable");
      expect(await bookRoles()).toEqual([]);
      const otherRole = await subject.module.role.create({
        data: {
          slug: randomUUID(),
          title: "Existing benefit",
          availableOnRegistration: false,
        },
      });
      await productRoles.create({
        data: {
          roleId: otherRole.id,
          ecommerceModuleProductId: book.product.id,
          variant: "permanent",
        },
      });
      await expect(
        subject.authorPublications.create(adminScope, {
          ...linked,
          requestId: randomUUID(),
        }),
      ).rejects.toThrow("Publication product is unavailable");
      for (const owned of [store, secondStore]) {
        await subject.module.subjectsToEcommerceModuleStores.create({
          data: {
            variant: "owner",
            subjectId: adminScope.subjectId,
            ecommerceModuleStoreId: owned.id,
          },
        });
      }
      const visible = await products.list(adminScope);
      expect(visible.stores.map(({ id }) => id).sort()).toEqual(
        [store.id, secondStore.id].sort(),
      );
      const fromAdmin = await subject.authorPublications.create(adminScope, {
        ...linked,
        requestId: randomUUID(),
      });
      expect(
        (
          await subject.authorPublications.workspace({
            ...adminScope,
            articleId: fromAdmin.id,
          })
        ).article?.productIds,
      ).toEqual([...linked.productIds].sort());
      const linkedArticle = await subject.authorPublications.create(
        channelScope,
        { ...linked, requestId: randomUUID() },
      );
      const linkedScope = { ...channelScope, articleId: linkedArticle.id };
      await subject.authorPublications.update(linkedScope, linked);
      expect(
        (await subject.authorPublications.workspace(linkedScope)).article
          ?.productIds,
      ).toEqual([...linked.productIds].sort());
      const bookRole = await products.resolveRole({
        ...scope,
        productId: book.product.id,
      });
      expect(bookRole).not.toBe(otherRole.id);
      expect(await bookRoles()).toHaveLength(2);
      const passRole = await products.resolveRole({
        ...scope,
        productId: pass.product.id,
      });
      const downloadRole = await products.resolveRole({
        ...scope,
        productId: download.product.id,
      });
      expect(downloadRole).not.toBe(bookRole);
      await subject.authorPublications.update(linkedScope, {
        ...linked,
        productIds: [],
      });
      expect(
        (await subject.authorPublications.workspace(linkedScope)).article
          ?.productIds,
      ).toEqual([]);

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
      await wallets.assign({
        storeId: secondStore.id,
        walletId: revenueWallet.id,
        role: "revenue",
        currencyId: currency.id,
      });
      await billing.walletsToCurrencies.applyDelta(
        buyerWallet.id,
        currency.id,
        "70",
      );
      const proceed = new Proceed({
        repository: subject.repository,
        module: subject.module,
        modules: subject.modules,
        notify: (props) => subject.notify(props),
        ecommerceProductCheckout: async () => {
          throw new Error("Unexpected external checkout");
        },
      });
      for (const [product, purchasedRoleId] of [
        [permanent, roleId],
        [subscription, recurringRoleId],
        [
          {
            productId: pass.product.id,
            offerId: pass.offer.id,
            interval: "month",
          },
          passRole,
        ],
        [
          {
            productId: book.product.id,
            offerId: book.offer.id,
            interval: undefined,
          },
          bookRole,
        ],
        [
          {
            productId: download.product.id,
            offerId: download.offer.id,
            interval: undefined,
          },
          downloadRole,
        ],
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
        const publication = { ...scope, articleId: article.id };
        const first = await subject.authorPublications.createWidget(
          publication,
          {
            title: { en: "Members" },
            description: text("Paid continuation"),
            orderIndex: 0,
          },
        );
        const second = await subject.authorPublications.createWidget(
          publication,
          {
            title: { en: "Preparation" },
            description: text("Read this first"),
            orderIndex: 1,
          },
        );
        const order = [
          second.privateWidgets[1].placementId,
          first.privateWidgets[0].placementId,
        ];
        const update = {
          title: article.title,
          description: article.description,
          visibility: article.visibility,
          orderedPlacementIds: order,
        };
        await subject.authorPublications.update(publication, update);
        await subject.authorPublications.update(publication, update);
        const reopened =
          await subject.authorPublications.workspace(publication);
        expect(
          reopened.article?.privateWidgets.map((section) => section.title.en),
        ).toEqual(["Preparation", "Members"]);
        expect(reopened.article?.productIds).toEqual([product.productId]);
        const placements =
          await subject.modules.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
            article.id,
          );
        expect(placements.map(({ id }) => id)).toEqual(order);
        const placement = placements[1];
        const id = placement.websiteBuilderModuleWidgetId;
        const authorize = () =>
          subject.isAuthorizedService.execute({
            permission: {
              type: "HTTP",
              method: "GET",
              route: `${widgetRoute}/${id}`,
            },
            authorization: { value },
          });
        // The second purchase must remain locked even after the first one succeeds.
        await expect(authorize()).rejects.toThrow("Permission error");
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
        await expect(authorize()).resolves.toEqual({ ok: true, public: false });
        const unlocked = await subject.modules.websiteBuilder.widget.findById({
          id,
        });
        expect(unlocked?.description?.en).toContain("Paid continuation");
      }
      expect(
        await billing.walletsToCurrencies.total(revenueWallet.id, currency.id),
      ).toBe("62.5");

      await subject.module.role.module.rolesToEcommerceModuleProducts.create({
        data: {
          roleId,
          ecommerceModuleProductId: subscription.productId,
          variant: "default",
        },
      });
      await expect(
        products.resolveRole({ ...scope, productId: permanent.productId }),
      ).rejects.toThrow("Publication product role is ambiguous");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 65000);
