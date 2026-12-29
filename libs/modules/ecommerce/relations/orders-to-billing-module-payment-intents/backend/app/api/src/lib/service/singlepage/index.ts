import type { IOrderWork } from "@sps/ecommerce/models/order/sdk/model/src/lib/work";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { WalletCheckoutTerms } from "../startup/wallet-checkout-terms";
import { createService as createPaymentOrderLines } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createAcceptedOffers } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createDepositWalletService } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  RelationTarget,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  type IWalletPurchaseTerms,
  type IPurchaseSnapshot,
  type IAcceptedPurchaseTerms,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import type {
  IModel,
  IInsertSchema,
  IPaymentAllocationSelection,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import type { Service as AttributeService } from "@sps/ecommerce/models/attribute/backend/app/api/src/lib/service";
import { Repository } from "../../repository";
import { OrdersToBillingModulePaymentIntentsDI } from "../../di";
import { Service as Reservation } from "../startup/reservation";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IReservationLine } from "./reservation";

interface IWritablePurchaseSnapshot extends IAcceptedPurchaseTerms {
  amount?: string;
  currencyId?: string;
  parentLineId?: string | null;
  charge: IAcceptedPurchaseTerms["charge"] &
    Partial<IPurchaseSnapshot["charge"]> & { lineId?: string };
}

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  private async commerce() {
    const { createServices } =
      await import("@sps/ecommerce/backend/app/api/src/lib/services");
    return this.appAssembly.getOrCreate(createServices);
  }

  purchaseHistoryProjection(alias: string) {
    return this.repository.acceptedPurchaseProjection(alias);
  }

  protected checkoutProjection(alias: string) {
    return this.repository.checkoutProjection(alias);
  }

  async insertWalletCheckout(input: {
    orderId: string;
    paymentIntentId: string;
    terms: IWalletPurchaseTerms;
    lines: { lineId: string; offerId: string; providerOfferId?: string }[];
    assignments: {
      assignmentId: string;
      variant: string;
      orderIndex: number;
    }[];
    tariff?: string;
  }) {
    const services = await this.commerce();
    const orderPaymentAllocationId = await this.repository.insertWalletCheckout(
      input.orderId,
      input.paymentIntentId,
      input.terms,
    );
    if (input.lines.length) {
      await services.ordersToBillingModulePaymentIntentsToOrdersToProducts.bindWalletCheckout(
        input.lines.map((l, orderIndex) => ({
          orderPaymentAllocationId,
          variant: "wallet-line",
          orderIndex,
          orderLineId: l.lineId,
        })),
      );
      await services.ordersToBillingModulePaymentIntentsToStoresToProducts.bindWalletCheckout(
        input.lines.flatMap((l, orderIndex) => [
          {
            orderPaymentAllocationId,
            variant: "wallet-offer",
            orderIndex,
            offerId: l.offerId,
          },
          ...(l.providerOfferId
            ? [
                {
                  orderPaymentAllocationId,
                  variant: "wallet-provider",
                  orderIndex,
                  offerId: l.providerOfferId,
                },
              ]
            : []),
        ]),
      );
    }
    await services.ordersToBillingModulePaymentIntentsToStoresToBillingModuleWallets.bindWalletCheckout(
      input.assignments.map(({ assignmentId, variant, orderIndex }) => ({
        orderPaymentAllocationId,
        storesToBillingModuleWalletsId: assignmentId,
        variant,
        orderIndex,
      })),
    );
    if (input.tariff)
      await services.ordersToBillingModulePaymentIntentsToStoresToProductsToAttributes.bindWalletCheckout(
        [
          {
            orderPaymentAllocationId,
            storesToProductsToAttributesId: input.tariff,
            variant: "bank-tariff",
          },
        ],
      );
  }

  async releaseWalletCheckoutSelection(paymentIntentId: string) {
    return this.repository.inTransaction(async () => {
      const intents =
        this.modules.billing.paymentIntent.readProjection("canceled_intents");
      await intents.track({
        and: [{ column: "id", method: "eq", value: paymentIntentId }],
      });
      const canceled = this.readQueries
        .select({ id: intents.records.id })
        .from(intents.records)
        .where(
          and(
            eq(intents.records.id, paymentIntentId),
            eq(intents.records.status, "canceled"),
          ),
        );
      const ids = await this.repository.clearWalletCheckout(sql`(${canceled})`);
      if (!ids.length) return;
      const owners = await this.commerce();
      await owners.ordersToBillingModulePaymentIntentsToOrdersToProducts.releaseWalletCheckout(
        ids,
      );
      await owners.ordersToBillingModulePaymentIntentsToStoresToProducts.releaseWalletCheckout(
        ids,
      );
      await owners.ordersToBillingModulePaymentIntentsToStoresToBillingModuleWallets.releaseWalletCheckout(
        ids,
      );
      await owners.ordersToBillingModulePaymentIntentsToStoresToProductsToAttributes.releaseWalletCheckout(
        ids,
      );
    });
  }

  async hasDepositWallet(id: string) {
    const owners = await this.commerce();
    const depositWalletSource =
      owners.ordersToBillingModulePaymentIntentsToBillingModuleWallets.purchaseHistoryProjection(
        "checkout_depositwallet",
      );
    const DepositWallet = depositWalletSource.records;
    await depositWalletSource.track({
      and: [
        {
          column: "orderPaymentAllocationId",
          method: "eq",
          value: id,
        },
      ],
    });
    const [wallet] = await this.readQueries
      .select({ id: DepositWallet.id })
      .from(DepositWallet)
      .where(
        and(
          eq(DepositWallet.variant, "deposit"),
          eq(DepositWallet.orderPaymentAllocationId, id),
        ),
      )
      .limit(1);
    return Boolean(wallet);
  }

  async workForWalletCheckout(orderId: string) {
    const owners = await this.commerce();
    const orderSource = owners.order.readProjection("checkout_order");
    const Order = orderSource.records;
    await orderSource.track();
    const [order] = await this.readQueries
      .select({ work: Order.fulfillmentWork })
      .from(Order)
      .where(eq(Order.id, orderId));
    return order?.work;
  }

  async walletProviderOffers(offerIds: string[]) {
    if (!offerIds.length) return [];
    const owners = await this.commerce();
    const offerProviderSource =
      owners.storesToProductsToStoresToProducts.readProjection(
        "checkout_offerprovider",
      );
    const OfferProvider = offerProviderSource.records;
    const offerSource =
      owners.storesToProducts.purchaseHistoryProjection("checkout_offer");
    const Offer = offerSource.records;
    await Promise.all([offerProviderSource.track(), offerSource.track()]);
    return this.readQueries
      .select({
        offerId: OfferProvider.sourceStoresToProductsId,
        provider: Offer._.selectedFields,
      })
      .from(OfferProvider)
      .innerJoin(Offer, eq(Offer.id, OfferProvider.targetStoresToProductsId))
      .where(
        and(
          eq(OfferProvider.variant, "fulfilled-by"),
          inArray(OfferProvider.sourceStoresToProductsId, offerIds),
        ),
      );
  }

  async checkoutTariff(offerId: string, versionId: string) {
    const owners = await this.commerce();
    const offerAttributeSource =
      owners.storesToProductsToAttributes.readProjection(
        "checkout_offerattribute",
      );
    const OfferAttribute = offerAttributeSource.records;
    const attributeSource =
      owners.attribute.purchaseHistoryProjection("checkout_attribute");
    const Attribute = attributeSource.records;
    await Promise.all([offerAttributeSource.track(), attributeSource.track()]);
    const [row] = await this.readQueries
      .select({ id: OfferAttribute.id, price: Attribute.bankPrice })
      .from(OfferAttribute)
      .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
      .where(
        and(
          eq(OfferAttribute.variant, "bank-price"),
          eq(OfferAttribute.storesToProductsId, offerId),
          eq(OfferAttribute.attributeId, versionId),
        ),
      );
    return row;
  }

  async walletCheckoutFacts(ids: string[]) {
    const owners = await this.commerce();
    const paidLineSource =
      owners.ordersToBillingModulePaymentIntentsToOrdersToProducts.readProjection(
        "checkout_paidline",
      );
    const PaidLine = paidLineSource.records;
    const paidOfferSource =
      owners.ordersToBillingModulePaymentIntentsToStoresToProducts.readProjection(
        "checkout_paidoffer",
      );
    const PaidOffer = paidOfferSource.records;
    const walletAssignmentSource =
      owners.ordersToBillingModulePaymentIntentsToStoresToBillingModuleWallets.readProjection(
        "checkout_walletassignment",
      );
    const WalletAssignment = walletAssignmentSource.records;
    const tariffSource =
      owners.ordersToBillingModulePaymentIntentsToStoresToProductsToAttributes.readProjection(
        "checkout_tariff",
      );
    const Tariff = tariffSource.records;
    const offerSource =
      owners.storesToProducts.purchaseHistoryProjection("checkout_offer");
    const Offer = offerSource.records;
    const assignmentSource =
      owners.storesToBillingModuleWallets.ledgerProjection(
        "checkout_assignment",
      );
    const Assignment = assignmentSource.records;
    const offerAttributeSource =
      owners.storesToProductsToAttributes.purchaseHistoryProjection(
        "checkout_offerattribute",
      );
    const OfferAttribute = offerAttributeSource.records;
    const attributeSource =
      owners.attribute.purchaseHistoryProjection("checkout_attribute");
    const Attribute = attributeSource.records;
    await Promise.all([
      paidLineSource.track(),
      paidOfferSource.track(),
      walletAssignmentSource.track(),
      tariffSource.track(),
      offerSource.track(),
      assignmentSource.track(),
      offerAttributeSource.track(),
      attributeSource.track(),
    ]);
    const [lines, offers, assignments, tariffs] = await Promise.all([
      this.readQueries
        .select()
        .from(PaidLine)
        .where(
          and(
            eq(PaidLine.variant, "wallet-line"),
            inArray(PaidLine.orderPaymentAllocationId, ids),
          ),
        ),
      this.readQueries
        .select({
          link: PaidOffer._.selectedFields,
          offer: Offer._.selectedFields,
        })
        .from(PaidOffer)
        .innerJoin(Offer, eq(Offer.id, PaidOffer.offerId))
        .where(
          and(
            inArray(PaidOffer.variant, ["wallet-offer", "wallet-provider"]),
            inArray(PaidOffer.orderPaymentAllocationId, ids),
          ),
        ),
      this.readQueries
        .select({
          link: WalletAssignment._.selectedFields,
          assignment: Assignment._.selectedFields,
        })
        .from(WalletAssignment)
        .innerJoin(
          Assignment,
          eq(Assignment.id, WalletAssignment.storesToBillingModuleWalletsId),
        )
        .where(inArray(WalletAssignment.orderPaymentAllocationId, ids)),
      this.readQueries
        .select({
          link: Tariff._.selectedFields,
          offer: Offer._.selectedFields,
          price: Attribute.bankPrice,
          versionId: Attribute.id,
          publishedAt: Attribute.datetime,
        })
        .from(Tariff)
        .innerJoin(
          OfferAttribute,
          eq(OfferAttribute.id, Tariff.storesToProductsToAttributesId),
        )
        .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
        .innerJoin(Offer, eq(Offer.id, OfferAttribute.storesToProductsId))
        .where(
          and(
            eq(Tariff.variant, "bank-tariff"),
            inArray(Tariff.orderPaymentAllocationId, ids),
          ),
        ),
    ]);
    return { lines, offers, assignments, tariffs };
  }

  async readWalletCheckouts(
    filter: { receiptIds: string[] } | { orderIds: string[] },
  ) {
    const byReceipt = "receiptIds" in filter;
    const ids = byReceipt ? filter.receiptIds : filter.orderIds;
    if (!ids.length) {
      return [];
    }
    const owners = await this.commerce();
    const tableSource = this.checkoutProjection("checkout_table");
    const Table = tableSource.records;
    const orderSource =
      owners.order.purchaseHistoryProjection("checkout_order");
    const Order = orderSource.records;
    const paymentIntentSource =
      this.modules.billing.paymentIntent.purchaseHistoryProjection(
        "checkout_paymentintent",
      );
    const PaymentIntent = paymentIntentSource.records;
    const intentInvoiceSource =
      this.modules.billing.paymentIntentsToInvoices.readProjection(
        "checkout_intentinvoice",
      );
    const IntentInvoice = intentInvoiceSource.records;
    const invoiceSource =
      this.modules.billing.invoice.purchaseHistoryProjection(
        "checkout_invoice",
      );
    const Invoice = invoiceSource.records;
    const receiptSource =
      this.modules.billing.transaction.readProjection("checkout_receipt");
    const Receipt = receiptSource.records;
    await Promise.all([
      tableSource.track(),
      orderSource.track(),
      paymentIntentSource.track(),
      intentInvoiceSource.track(),
      invoiceSource.track(),
      receiptSource.track(),
    ]);
    const rows = await this.readQueries
      .selectDistinct({
        linkId: Table.id,
        id: Table.billingModulePaymentIntentId,
        currencyId: PaymentIntent.checkoutCurrencyId,
        amount: sql<string>`trim_scale(${PaymentIntent.amount})::text`,
        interval: sql<string | null>`${PaymentIntent.interval}`,
        work: sql<IOrderWork | null>`${Order.fulfillmentWork}`.mapWith(
          (value: IOrderWork | string) =>
            typeof value === "string"
              ? (JSON.parse(value) as IOrderWork)
              : value,
        ),
        orderId: Table.orderId,
        terms:
          sql<IWalletPurchaseTerms | null>`${Table.walletPurchaseTerms}`.mapWith(
            (value: IWalletPurchaseTerms | string) =>
              typeof value === "string"
                ? (JSON.parse(value) as IWalletPurchaseTerms)
                : value,
          ),
        status: PaymentIntent.status,
        invoiceId: Invoice.id,
        receiptId: sql<string | null>`${Receipt.id}`,
      })
      .from(Table)
      .innerJoin(Order, eq(Order.id, Table.orderId))
      .innerJoin(
        PaymentIntent,
        eq(PaymentIntent.id, Table.billingModulePaymentIntentId),
      )
      .innerJoin(
        IntentInvoice,
        eq(IntentInvoice.paymentIntentId, PaymentIntent.id),
      )
      .innerJoin(
        Invoice,
        and(
          eq(Invoice.id, IntentInvoice.invoiceId),
          eq(Invoice.provider, "wallet"),
        ),
      )
      .leftJoin(
        Receipt,
        and(
          sql`${Receipt.id}::text = ${Invoice.providerId}`,
          eq(PaymentIntent.status, "succeeded"),
          eq(Invoice.status, "paid"),
          eq(Receipt.operationType, "checkout"),
          eq(Receipt.state, "posted"),
        ),
      )
      .where(
        and(
          eq(Table.variant, "wallet-checkout"),
          isNotNull(Table.walletPurchaseTerms),
          inArray(byReceipt ? Receipt.id : Table.orderId, ids),
        ),
      );
    return rows;
  }

  async offerParties(ids: string[]) {
    if (!ids.length) {
      return new Map<string, { productId: string; storeId: string }>();
    }
    const owners = await this.commerce();
    const offerSource =
      owners.storesToProducts.readProjection("checkout_offer");
    const Offer = offerSource.records;
    await offerSource.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.readQueries
      .select({
        id: Offer.id,
        productId: Offer.productId,
        storeId: Offer.storeId,
      })
      .from(Offer)
      .where(inArray(Offer.id, ids));
    return new Map(rows.map((row) => [row.id, row]));
  }

  async currentProviderOffer(offerId: string, storeId: string) {
    const owners = await this.commerce();
    const offerProviderSource =
      owners.storesToProductsToStoresToProducts.readProjection(
        "checkout_offerprovider",
      );
    const OfferProvider = offerProviderSource.records;
    const offerSource =
      owners.storesToProducts.readProjection("checkout_offer");
    const Offer = offerSource.records;
    await offerProviderSource.track({
      and: [
        { column: "sourceStoresToProductsId", method: "eq", value: offerId },
      ],
    });
    await offerSource.track();
    const [row] = await this.readQueries
      .select({ id: Offer.id })
      .from(OfferProvider)
      .innerJoin(Offer, eq(Offer.id, OfferProvider.targetStoresToProductsId))
      .where(
        and(
          eq(OfferProvider.sourceStoresToProductsId, offerId),
          eq(OfferProvider.variant, "fulfilled-by"),
          eq(Offer.storeId, storeId),
        ),
      );
    if (!row) {
      throw new Error(
        "Conflict error. The accepted provider offer changed before the reservation",
      );
    }
    return row.id;
  }

  async currenciesForIntents(ids: string[]) {
    const currencies = new Map<string, string>();
    if (!ids.length) {
      return currencies;
    }
    const intentCurrencySource =
      this.modules.billing.paymentIntentsToCurrencies.readProjection(
        "checkout_intentcurrency",
      );
    const IntentCurrency = intentCurrencySource.records;
    await intentCurrencySource.track({
      and: [{ column: "paymentIntentId", method: "inArray", value: ids }],
    });
    const rows = await this.readQueries
      .select({
        intentId: IntentCurrency.paymentIntentId,
        currencyId: IntentCurrency.currencyId,
      })
      .from(IntentCurrency)
      .where(
        and(
          inArray(IntentCurrency.paymentIntentId, ids),
          eq(IntentCurrency.variant, "default"),
        ),
      );
    for (const row of rows) {
      const current = currencies.get(row.intentId);
      if (current && current !== row.currencyId) {
        throw new Error(
          "Conflict error. The payment intent has multiple checkout currencies",
        );
      }
      currencies.set(row.intentId, row.currencyId);
    }
    return currencies;
  }

  async stockRowsForOffers(offerIds: string[], attributeKey: string) {
    if (!offerIds.length) {
      return [];
    }
    const owners = await this.commerce();
    const offerAttributeSource =
      owners.storesToProductsToAttributes.readProjection(
        "checkout_offerattribute",
      );
    const OfferAttribute = offerAttributeSource.records;
    const attributeSource =
      owners.attribute.purchaseHistoryProjection("checkout_attribute");
    const Attribute = attributeSource.records;
    const keyAttributeSource = owners.attributeKeysToAttributes.readProjection(
      "checkout_keyattribute",
    );
    const KeyAttribute = keyAttributeSource.records;
    const attributeKeySource = owners.attributeKey.purchaseHistoryProjection(
      "checkout_attributekey",
    );
    const AttributeKey = attributeKeySource.records;
    await Promise.all([
      offerAttributeSource.track({
        and: [
          { column: "storesToProductsId", method: "inArray", value: offerIds },
        ],
      }),
      attributeSource.track(),
      keyAttributeSource.track(),
      attributeKeySource.track(),
    ]);
    return this.readQueries
      .select({
        offerId: OfferAttribute.storesToProductsId,
        attributeId: Attribute.id,
        number: Attribute.number,
      })
      .from(OfferAttribute)
      .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
      .innerJoin(KeyAttribute, eq(KeyAttribute.attributeId, Attribute.id))
      .innerJoin(AttributeKey, eq(KeyAttribute.attributeKeyId, AttributeKey.id))
      .where(
        and(
          inArray(OfferAttribute.storesToProductsId, offerIds),
          eq(AttributeKey.slug, attributeKey),
        ),
      );
  }

  hasOrderPayments(orderId: string, includeUnpaid = false) {
    return this.repository.hasOrderPayments(orderId, includeUnpaid);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (record.variant === "wallet-checkout") {
      throw new Error(
        "Permission error. Wallet checkout payment links are server managed",
      );
    }
    if ((await this.hasDepositWallet(record.id)) || record.depositCreditedAt) {
      throw new Error(
        "Permission error. The accepted wallet deposit cannot be deleted",
      );
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(OrdersToBillingModulePaymentIntentsDI.IAttributeService)
    readonly attribute: Pick<AttributeService, "update">,
  ) {
    super(repository);
  }

  protected get acceptedLine() {
    return new RelationTarget(
      createPaymentOrderLines(this.appAssembly),
      "orderPaymentAllocationId",
      "orderLineId",
      "accepted",
    );
  }

  protected get acceptedOffer() {
    return new RelationTarget(
      createAcceptedOffers(this.appAssembly),
      "orderPaymentAllocationId",
      "offerId",
      "accepted",
    );
  }

  protected get acceptedParent() {
    return new RelationTarget(
      createPaymentOrderLines(this.appAssembly),
      "orderPaymentAllocationId",
      "orderLineId",
      "accepted-parent",
    );
  }

  protected get acceptedProvider() {
    return new RelationTarget(
      createAcceptedOffers(this.appAssembly),
      "orderPaymentAllocationId",
      "offerId",
      "accepted-provider",
    );
  }

  private async withAcceptedSelections(
    rows: IModel[],
  ): Promise<IPaymentAllocationSelection[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map((row) => row.id);
    const snapshots = rows.filter((row) => row.purchaseSnapshot);
    const snapshotIds = snapshots.map((row) => row.id);
    const [offers, lines, parents, providers, currencies] = await Promise.all([
      this.acceptedOffer.targets(ids),
      this.acceptedLine.targets(ids),
      this.acceptedParent.targets(snapshotIds),
      this.acceptedProvider.targets(snapshotIds),
      this.currenciesForIntents(
        snapshots.map((row) => row.billingModulePaymentIntentId),
      ),
    ]);
    const offerIds = snapshots.flatMap((row) =>
      [offers.get(row.id), providers.get(row.id)].filter((id): id is string =>
        Boolean(id),
      ),
    );
    const parties = await this.offerParties(offerIds);
    return rows.map((row) => {
      const offerId = offers.get(row.id) ?? null;
      const orderLineId = lines.get(row.id) ?? null;
      const { purchaseSnapshot: terms, ...allocation } = row;
      if (!terms) {
        return { ...allocation, offerId, orderLineId, purchaseSnapshot: null };
      }
      const seller = offerId && parties.get(offerId);
      const provider = parties.get(providers.get(row.id) ?? "") ?? seller;
      const currencyId = currencies.get(row.billingModulePaymentIntentId);
      if (!offerId || !seller || !provider || !currencyId) {
        throw new Error(
          "Configuration error. Accepted order line is missing its offer or payment currency",
        );
      }
      const purchaseSnapshot: IPurchaseSnapshot = {
        ...terms,
        currencyId,
        amount: terms.charge.amount,
        parentLineId: parents.get(row.id) ?? null,
        charge: {
          ...terms.charge,
          offerId,
          productId: seller.productId,
          storeId: seller.storeId,
          providerStoreId: provider.storeId,
          quantity: row.reservationQuantity,
        },
      };
      return { ...allocation, offerId, orderLineId, purchaseSnapshot };
    });
  }

  private purchaseTerms(
    snapshot: IWritablePurchaseSnapshot,
  ): IAcceptedPurchaseTerms {
    const { amount, parentLineId, currencyId, charge, ...terms } = snapshot;
    const {
      offerId,
      productId,
      storeId,
      providerStoreId,
      quantity,
      lineId,
      ...pricing
    } = charge;
    return { ...terms, charge: pricing };
  }

  private async attachAcceptedParties(id: string, snapshot: IPurchaseSnapshot) {
    await this.acceptedParent.set(id, snapshot.parentLineId);
    const { offerId, storeId, providerStoreId } = snapshot.charge;
    const providerOffer =
      storeId === providerStoreId
        ? null
        : await this.currentProviderOffer(offerId, providerStoreId);
    await this.acceptedProvider.set(id, providerOffer);
  }

  async findSelection(props?: FindServiceProps) {
    return this.withAcceptedSelections(await this.find(props));
  }

  async findByIdSelection(props: { id: string }) {
    const row = await this.findById(props);
    return row ? (await this.withAcceptedSelections([row]))[0] : null;
  }

  protected get depositWallets() {
    return createDepositWalletService(this.appAssembly);
  }

  walletsByAllocation(ids: string[]) {
    return ids.length
      ? this.depositWallets.walletsByAllocation(ids)
      : Promise.resolve(new Map<string, string>());
  }

  bindWalletCheckout(quote: IWalletPurchaseQuote) {
    return new WalletCheckoutTerms(this).bind(quote);
  }

  walletCheckouts(filter: { receiptIds: string[] } | { orderIds: string[] }) {
    return new WalletCheckoutTerms(this).read(filter);
  }

  protected override async insert(data: IInsertSchema) {
    if (data.variant === "wallet-checkout") {
      throw new Error(
        "Permission error. Only wallet checkout can prepare its payment",
      );
    }
    if (data.depositCreditedAt != null) {
      throw new Error(
        "Permission error. Only order checkout can prepare a wallet deposit",
      );
    }
    const fields = {
      ...data,
      ...(data.purchaseSnapshot && {
        purchaseSnapshot: this.purchaseTerms(data.purchaseSnapshot),
      }),
    };
    return super.insert(fields);
  }

  async createSelection(props: {
    data: Omit<IInsertSchema, "purchaseSnapshot"> &
      Partial<
        Pick<
          IPaymentAllocationSelection,
          "offerId" | "orderLineId" | "purchaseSnapshot"
        >
      >;
  }) {
    const { orderLineId, offerId, purchaseSnapshot, ...fields } = props.data;
    return this.repository.inTransaction(async () => {
      const row = await this.create({
        data: {
          ...fields,
          purchaseSnapshot: purchaseSnapshot
            ? this.purchaseTerms(purchaseSnapshot)
            : null,
        },
      });
      if (orderLineId) {
        await this.acceptedLine.set(row.id, orderLineId);
      }
      if (offerId) {
        await this.acceptedOffer.set(row.id, offerId);
      }
      if (purchaseSnapshot) {
        await this.attachAcceptedParties(row.id, purchaseSnapshot);
      }
      return {
        ...row,
        orderLineId: orderLineId ?? null,
        offerId: offerId ?? null,
        purchaseSnapshot: purchaseSnapshot ?? null,
      };
    });
  }

  private async assertWritable(props: {
    id: string;
    data: Record<string, unknown>;
  }) {
    if (
      props.data.variant === "wallet-checkout" ||
      (await this.repository.isWalletCheckoutLink(props.id))
    ) {
      throw new Error(
        "Permission error. Wallet checkout payment links are server managed",
      );
    }
    if (props.data.depositCreditedAt !== undefined) {
      throw new Error(
        "Permission error. The accepted wallet deposit cannot be edited",
      );
    }
    const protectedFields = [
      "purchaseSnapshot",
      "billingModulePaymentIntentId",
      "offerId",
      "orderId",
      "orderLineId",
    ];
    if (
      protectedFields.some((key) => key in props.data) &&
      (await this.walletsByAllocation([props.id])).has(props.id)
    ) {
      throw new Error(
        "Permission error. The accepted wallet deposit cannot be edited",
      );
    }
  }

  override async update(props: { id: string; data: Partial<IModel> }) {
    return this.repository.inTransaction(async () => {
      await this.repository.lockAllocation(props.id);
      await this.assertWritable(props);
      const fields = {
        ...props.data,
        ...(props.data.purchaseSnapshot && {
          purchaseSnapshot: this.purchaseTerms(props.data.purchaseSnapshot),
        }),
      };
      const row = Object.keys(fields).length
        ? await this.repository.updateFirstByField("id", props.id, fields)
        : await super.findById(props);
      if (row && props.data.purchaseSnapshot === null) {
        await this.acceptedParent.set(row.id, null);
        await this.acceptedProvider.set(row.id, null);
      }
      return row ?? null;
    });
  }

  async updateSelection(props: {
    id: string;
    data: Partial<IPaymentAllocationSelection>;
  }) {
    return this.repository.inTransaction(async () => {
      await this.repository.lockAllocation(props.id);
      await this.assertWritable(props);
      const { orderLineId, offerId, purchaseSnapshot, ...fields } = props.data;
      const values = {
        ...fields,
        ...(purchaseSnapshot !== undefined && {
          purchaseSnapshot: purchaseSnapshot
            ? this.purchaseTerms(purchaseSnapshot)
            : null,
        }),
      };
      const row = Object.keys(values).length
        ? await this.repository.updateFirstByField("id", props.id, values)
        : await super.findById(props);
      if (!row) {
        return null;
      }
      if (orderLineId !== undefined) {
        await this.acceptedLine.set(row.id, orderLineId);
      }
      if (offerId !== undefined) {
        await this.acceptedOffer.set(row.id, offerId);
      }
      if (purchaseSnapshot) {
        await this.attachAcceptedParties(row.id, purchaseSnapshot);
      }
      if (purchaseSnapshot === null) {
        await this.acceptedParent.set(row.id, null);
        await this.acceptedProvider.set(row.id, null);
      }
      return (await this.withAcceptedSelections([row]))[0];
    });
  }

  /** The order owner holds its fulfillment lock while applying the matching wallet credit. */
  async claimDeposit(linkId: string, lineId: string) {
    const allocationIds = await this.acceptedLine.sources([lineId]);
    if (!allocationIds.includes(linkId)) {
      return false;
    }
    const prior = await super.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: allocationIds },
            { column: "depositCreditedAt", method: "isNotNull", value: null },
          ],
        },
      },
    });
    if (prior.length) {
      return false;
    }
    const claimed = await this.repository.consumeFirstByField(
      "id",
      linkId,
      { depositCreditedAt: new Date() },
      {
        and: [{ column: "depositCreditedAt", method: "isNull", value: null }],
      },
    );
    return Boolean(claimed);
  }

  // stock_quantity is the number of inventory units for a catalog offer.
  async stockForOffers(offerIds: string[]) {
    const rows = await this.stockRowsForOffers(offerIds, "stock_quantity");
    const result = new Map<string, { attributeId: string; quantity: number }>();
    for (const row of rows) {
      if (
        result.has(row.offerId) ||
        row.number === null ||
        !/^\d+(?:\.0+)?$/.test(row.number) ||
        !Number.isSafeInteger(Number(row.number))
      ) {
        throw new Error(
          "Configuration error. Reserved offer stock is invalid or ambiguous",
        );
      }
      result.set(row.offerId, {
        attributeId: row.attributeId,
        quantity: Number(row.number),
      });
    }
    return result;
  }

  async consumeWalletPurchase(charges: IOfferCharge[]) {
    const quantities = new Map<string, number>();
    for (const charge of charges) {
      if (charge.stockQuantity !== null) {
        quantities.set(
          charge.offerId,
          (quantities.get(charge.offerId) ?? 0) + charge.quantity,
        );
      }
    }
    const offerIds = [...quantities.keys()].sort();
    if (!offerIds.length) {
      return;
    }
    await this.lockOffers({ offerIds });
    const [stock, held] = await Promise.all([
      this.stockForOffers(offerIds),
      this.reservedQuantities({ offerIds }),
    ]);
    for (const [id, quantity] of quantities) {
      const current = stock.get(id);
      if (!current || current.quantity - (held[id] ?? 0) < quantity) {
        throw new Error(
          "Conflict error. Insufficient stock to settle wallet purchase",
        );
      }
      await this.writeStock(current.attributeId, current.quantity - quantity);
    }
  }

  private async writeStock(attributeId: string, quantity: number) {
    const attribute = await this.attribute.update({
      id: attributeId,
      data: { number: String(quantity) },
    });
    if (!attribute) {
      throw new Error("Not Found error. A reserved stock attribute is missing");
    }
  }

  async reservedQuantities(props: {
    offerIds: string[];
    excludePaymentIntentId?: string;
  }): Promise<Record<string, number>> {
    const quantities: Record<string, number> = Object.fromEntries(
      props.offerIds.map((id) => [id, 0]),
    );
    if (!props.offerIds.length) {
      return quantities;
    }
    const allocationIds = await this.acceptedOffer.sources(props.offerIds);
    if (!allocationIds.length) {
      return quantities;
    }
    const rows = await this.findSelection({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: allocationIds },
            {
              column: "reservationStatus",
              method: "inArray",
              value: ["held", "reconciliation"],
            },
            ...(props.excludePaymentIntentId
              ? [
                  {
                    column: "billingModulePaymentIntentId",
                    method: "ne" as const,
                    value: props.excludePaymentIntentId,
                  },
                ]
              : []),
          ],
        },
      },
    });
    for (const row of rows) {
      if (row.offerId) {
        quantities[row.offerId] += Math.max(0, row.reservationQuantity);
      }
    }
    return quantities;
  }

  private reservation() {
    return new Reservation({
      lockOffers: (props) => this.lockOffers(props),
      service: {
        findSelection: (props) => this.findSelection(props),
        createSelection: (props) => this.createSelection(props),
        walletsByAllocation: (ids) => this.walletsByAllocation(ids),
        bindDepositWallet: (id, walletId) =>
          this.depositWallets.create({
            data: {
              orderPaymentAllocationId: id,
              billingModuleWalletId: walletId,
            },
          }),
        update: (props) => this.update(props),
        stockForOffers: (offerIds) => this.stockForOffers(offerIds),
        reservedQuantities: (props) => this.reservedQuantities(props),
        writeStock: (attributeId, quantity) =>
          this.writeStock(attributeId, quantity),
      },
    });
  }

  lockOffers(props: { offerIds: string[] }) {
    return this.commerce().then((services) =>
      services.storesToProducts.lockOffers(props),
    );
  }

  withOfferLocks<T>(
    props: { offerIds: string[] },
    operation: () => Promise<T>,
  ) {
    return this.repository.inTransaction(async () => {
      await this.lockOffers(props);
      return operation();
    });
  }

  reserveCharges(props: {
    paymentIntentId: string;
    lines: IReservationLine[];
  }) {
    if (props.lines.some((line) => line.depositWalletId)) {
      return this.withOfferLocks(
        { offerIds: props.lines.map((line) => line.offerId) },
        () => this.reservation().reserve(props),
      );
    }
    return this.reservation().reserve(props);
  }

  settleReservations(props: {
    paymentIntentIds: string[];
    requiresReconciliation?: boolean;
  }) {
    return this.reservation().settle(props);
  }

  async canRecordLatePayment(props: { paymentIntentIds: string[] }) {
    const rows = await this.findSelection({
      params: {
        filters: {
          and: [
            {
              column: "billingModulePaymentIntentId",
              method: "inArray",
              value: props.paymentIntentIds,
            },
          ],
        },
      },
    });
    return (
      props.paymentIntentIds.length > 0 &&
      props.paymentIntentIds.every((id) =>
        rows.some(
          (row) =>
            row.billingModulePaymentIntentId === id &&
            row.purchaseSnapshot &&
            ["held", "released", "reconciliation"].includes(
              row.reservationStatus,
            ),
        ),
      )
    );
  }

  releaseReservations(props: { paymentIntentIds: string[] }) {
    return this.reservation().release(props);
  }
}
