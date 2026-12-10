import { currencyPrecision } from "@sps/shared-utils";
import type { IOrderWork } from "@sps/ecommerce/models/order/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

export class Service {
  constructor(private readonly subject: SubjectServiceDependencies) {}

  async forOrder(work: IOrderWork) {
    const { billing, ecommerce } = this.subject.modules;
    const currencyId = ecommerce.order.work.tariff(work)?.currencyId;
    if (!currencyId) return undefined;
    const [history, currency] = await Promise.all([
      ecommerce.order.walletSettlement.history({
        orderId: work.orderId,
        includeExpenses: false,
      }),
      billing.currency.findById({ id: currencyId }),
    ]);
    if (!currency) return undefined;
    const paid = history.totals[currencyId]?.paid ?? "0";
    return {
      amount: Number(paid),
      exactAmount: paid,
      precision: currencyPrecision(currency),
      symbol: currency.symbol,
      currencySlug: currency.slug,
    };
  }
}
