import type { IOrderLineTotals } from "@sps/ecommerce/relations/orders-to-products/sdk/model";

export function scalarAmount(totals: IOrderLineTotals["totals"] | undefined) {
  if (!totals?.length) return undefined;
  const currency = totals[0].billingModuleCurrency.id;
  if (totals.some((entry) => entry.billingModuleCurrency.id !== currency)) {
    return undefined;
  }
  return String(totals.reduce((sum, entry) => sum + entry.total, 0));
}
