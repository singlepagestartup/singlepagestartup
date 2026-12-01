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
    const transfers = await billing.transaction.find(
      inIds("taskId", taskIds, {
        storeId: work.storeId,
        senderId: work.customerId,
        kind: "transfer",
        state: "posted",
        purpose: "agent-work",
      }),
    );
    // The ledger records task-level charges. A shared task needs an explicit
    // allocation before its charges can be attributed to any individual order.
    const chargedTaskIds = new Set(
      transfers.flatMap(({ taskId }) => (taskId ? [taskId] : [])),
    );
    if (chargedTaskIds.size) {
      const orders = await crm.tasksToEcommerceModuleOrders.find(
        inIds("taskId", chargedTaskIds),
      );
      if (orders.some(({ orderId }) => orderId !== work.orderId)) {
        return undefined;
      }
    }
    const currencyIds = new Set(transfers.map(({ currencyId }) => currencyId));
    if (work.workTokenTariff?.currencyId) {
      currencyIds.add(work.workTokenTariff.currencyId);
    }
    if (currencyIds.size !== 1) {
      return undefined;
    }
    const [currencyId] = currencyIds;
    const currency = await billing.currency.findById({ id: currencyId });
    if (!currency) {
      return undefined;
    }
    const amount = transfers.reduce(
      (sum, transfer) => sum.plus(transfer.amount),
      new Money(0),
    );
    return {
      amount: amount.toNumber(),
      precision: currencyPrecision(currency),
      symbol: currency.symbol,
      currencySlug: currency.slug,
    };
  }
}
