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
  walletCheckoutVariant,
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

  hasOrderPayments(orderId: string, includeUnpaid = false) {
    return this.repository.hasOrderPayments(orderId, includeUnpaid);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (record.variant === walletCheckoutVariant) {
      throw new Error(
        "Permission error. Wallet checkout payment links are server managed",
      );
    }
    if (
      (await this.repository.hasDepositWallet(record.id)) ||
      record.depositCreditedAt
    ) {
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
      this.repository.currenciesForIntents(
        snapshots.map((row) => row.billingModulePaymentIntentId),
      ),
    ]);
    const offerIds = snapshots.flatMap((row) =>
      [offers.get(row.id), providers.get(row.id)].filter((id): id is string =>
        Boolean(id),
      ),
    );
    const parties = await this.repository.offerParties(offerIds);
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
        : await this.repository.currentProviderOffer(offerId, providerStoreId);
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
    return new WalletCheckoutTerms(this.repository).bind(quote);
  }

  releaseWalletCheckoutSelection(paymentIntentId: string) {
    return this.repository.releaseWalletCheckoutSelection(paymentIntentId);
  }

  walletCheckouts(filter: { receiptIds: string[] } | { orderIds: string[] }) {
    return new WalletCheckoutTerms(this.repository).read(filter);
  }

  protected override async insert(data: IInsertSchema) {
    if (data.variant === walletCheckoutVariant) {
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
      props.data.variant === walletCheckoutVariant ||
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
    const rows = await this.repository.stockRowsForOffers(
      offerIds,
      "stock_quantity",
    );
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
      repository: this.repository,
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
    return this.repository.lockOffers(props);
  }

  withOfferLocks<T>(
    props: { offerIds: string[] },
    operation: () => Promise<T>,
  ) {
    return this.repository.withOfferLocks(props, operation);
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
