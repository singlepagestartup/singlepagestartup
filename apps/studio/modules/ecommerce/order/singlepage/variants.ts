import { Component as CustomerPurchases } from "./customer-purchases";
import { Component as CustomerOverview } from "./customer-overview";
import { Component as CustomerList } from "./customer-list";
import { Component as StoreOverview } from "./store-overview";
import { Component as StoreList } from "./store-list";
import { Component as DepositSummary } from "./deposit-summary";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as CheckoutConfirmationDefault } from "./checkout-confirmation-default/index";
import { Component as CheckoutDetailsDefault } from "./checkout-details-default/index";
import { Component as CheckoutPaymentDefault } from "./checkout-payment-default/index";
import { Component as CheckoutStepperDefault } from "./checkout-stepper-default/index";
import { Component as HistoryDefault } from "./history-default/index";
import { Component as SummaryDefault } from "./summary-default/index";
import { Component as WorkCheckout } from "./work-checkout";

export const variants = {
  "customer-purchases": CustomerPurchases,
  "customer-overview": CustomerOverview,
  "customer-list": CustomerList,
  "store-overview": StoreOverview,
  "store-list": StoreList,
  "deposit-summary": DepositSummary,
  "work-checkout": WorkCheckout,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
  "checkout-confirmation-default": CheckoutConfirmationDefault,
  "checkout-details-default": CheckoutDetailsDefault,
  "checkout-payment-default": CheckoutPaymentDefault,
  "checkout-stepper-default": CheckoutStepperDefault,
  "history-default": HistoryDefault,
  "summary-default": SummaryDefault,
};
