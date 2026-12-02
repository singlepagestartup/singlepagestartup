import { orderWorkTariff } from "@sps/ecommerce/models/order/sdk/model";
import Decimal from "decimal.js";
import { currencyPrecision } from "@sps/shared-utils";
import type { IOrderWork } from "@sps/ecommerce/models/order/sdk/model";
import type { SubjectServiceDependencies } from "../../index";
import { criteria, inIds } from "../customer-work/utils";

const Money = Decimal.clone({ precision: 56 });

export class Service {
  constructor(private readonly subject: SubjectServiceDependencies) {}

  async forOrder(work: IOrderWork) {
    const { billing, crm } = this.subject.modules;
    const links = await crm.tasksToEcommerceModuleOrders.find(
      criteria({ orderId: work.orderId }),
    );
    const taskIds = new Set([
      work.taskId,
      ...links.map(({ taskId }) => taskId),
    ]);
    const operations =
      await this.subject.module.subjectsToBillingModuleTransactions.forTasks(
        work.storeId,
        [...taskIds],
        { senderId: work.customerId },
      );
    const charges: { amount: string; currencyId: string }[] = [];
    const chargedTaskIds = new Set<string>();
    for (const receipt of operations) {
      let amount: string;
      if (
        receipt.kind === "reserve" &&
        receipt.state === "settled" &&
        receipt.settlement
      ) {
        const funding = receipt.workFunding;
        if (
          funding &&
          (funding.payer !== "customer" ||
            (funding.orderId && funding.orderId !== work.orderId))
        ) {
          continue;
        }
        // The settled total includes the portion paid through a provider advance.
        amount = receipt.settlement.workAmount;
      } else if (
        receipt.kind === "transfer" &&
        receipt.state === "posted" &&
        !receipt.reservationId
      ) {
        amount = receipt.amount;
      } else {
        continue;
      }
      charges.push({ currencyId: receipt.currencyId, amount });
      if (!receipt.workFunding?.orderId && receipt.taskId) {
        chargedTaskIds.add(receipt.taskId);
      }
    }
    if (chargedTaskIds.size) {
      const orders = await crm.tasksToEcommerceModuleOrders.find(
        inIds("taskId", chargedTaskIds),
      );
      if (orders.some(({ orderId }) => orderId !== work.orderId)) {
        return undefined;
      }
    }
    const currencyIds = new Set(charges.map(({ currencyId }) => currencyId));
    const tariff = orderWorkTariff(work);
    if (tariff?.currencyId) {
      currencyIds.add(tariff.currencyId);
    }
    if (currencyIds.size !== 1) {
      return undefined;
    }
    const [currencyId] = currencyIds;
    const currency = await billing.currency.findById({ id: currencyId });
    if (!currency) {
      return undefined;
    }
    const amount = charges.reduce(
      (sum, charge) => sum.plus(charge.amount),
      new Money(0),
    );
    return {
      amount: amount.toNumber(),
      exactAmount: amount.toFixed(),
      precision: currencyPrecision(currency),
      symbol: currency.symbol,
      currencySlug: currency.slug,
    };
  }
}
