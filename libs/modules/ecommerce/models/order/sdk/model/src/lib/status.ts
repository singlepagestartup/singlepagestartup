import { translate } from "@sps/shared-configuration";
import singlepageLabels from "./singlepage/status-labels.json";
import startupLabels from "./startup/status-labels.json";

const activeOrderStates = new Set([
  "new",
  "paying",
  "paid",
  "approving",
  "packaging",
  "delivering",
]);

interface ISubscriptionPeriod {
  subscriptionPeriodInvoiceId?: string | null;
  subscriptionPeriodEndsAt?: Date | null;
  subscriptionRevokedAt?: Date | null;
}

export function orderDisplayStatus(
  status: string,
  workState?: string | null,
  period?: ISubscriptionPeriod,
) {
  if (period?.subscriptionPeriodInvoiceId && period.subscriptionPeriodEndsAt) {
    if (period.subscriptionRevokedAt) return "subscription-revoked";
    if (status === "requested_cancelation") return "renewal-stopped";
    if (status === "delivering" || status === "delivered")
      return "subscription-paid";
  }
  if (workState && activeOrderStates.has(status)) return workState;
  return status === "cancelled" ? "canceled" : status;
}

export function orderStatusLabel(status: string, language: string) {
  return (
    translate(singlepageLabels, startupLabels, language, status) ||
    translate(singlepageLabels, startupLabels, language, "unknown")
  );
}
