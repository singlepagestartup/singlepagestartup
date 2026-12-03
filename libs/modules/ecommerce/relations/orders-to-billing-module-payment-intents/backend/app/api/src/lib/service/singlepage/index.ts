import { createService as createDepositWalletService } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import {
  Table,
  walletCheckoutVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import type { Service as AttributeService } from "@sps/ecommerce/models/attribute/backend/app/api/src/lib/service";
import { Repository } from "../../repository";
import { OrdersToBillingModulePaymentIntentsDI } from "../../di";
import { Service as Reservation } from "../startup/reservation";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IReservationLine } from "./reservation";

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  constructor(
    @inject(DI.IRepository) readonly repository: Repository,
    @inject(OrdersToBillingModulePaymentIntentsDI.IAttributeService)
    readonly attribute: Pick<AttributeService, "update">,
  ) {
    super(repository);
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
    return this.repository.bindWalletCheckout(quote);
  }

  walletCheckouts(filter: { receiptIds: string[] } | { orderIds: string[] }) {
    return this.repository.walletCheckouts(filter);
  }

  protected override insert(data: Record<string, unknown>) {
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
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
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
    return super.update(props);
  }

  override async delete(props: { id: string }) {
    if (await this.repository.isWalletCheckoutLink(props.id)) {
      throw new Error(
        "Permission error. Wallet checkout payment links are server managed",
      );
    }
    if ((await this.walletsByAllocation([props.id])).has(props.id)) {
      throw new Error(
        "Permission error. The accepted wallet deposit cannot be deleted",
      );
    }
    return super.delete(props);
  }

  /** The order owner holds its fulfillment lock while applying the matching wallet credit. */
  async claimDeposit(linkId: string, lineId: string) {
    const prior = await this.find({
      params: {
        filters: {
          and: [
            { column: "orderLineId", method: "eq", value: lineId },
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
        and: [
          { column: "orderLineId", method: "eq", value: lineId },
          { column: "depositCreditedAt", method: "isNull", value: null },
        ],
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
    const rows = await this.find({
      params: {
        filters: {
          and: [
            { column: "offerId", method: "inArray", value: props.offerIds },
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
        find: (props) => this.find(props),
        create: (props) => this.create(props),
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
    const rows = await this.find({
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
