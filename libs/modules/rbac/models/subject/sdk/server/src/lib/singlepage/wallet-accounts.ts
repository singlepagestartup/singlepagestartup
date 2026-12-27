import type { z } from "zod";
import {
  route,
  serverHost,
  type IWalletOverview,
  type IAccountWallet,
  type IWalletResults,
  walletPaths,
  createWalletSchema,
  storeWalletsSchema,
  storeWalletAssignmentsSchema,
  createStoreRevenueAccountSchema,
  assignStoreWalletSchema,
  endStoreWalletAssignmentSchema,
  publishOfferPriceSchema,
  offerPriceHistorySchema,
  walletSchema,
  walletHistorySchema,
  updateWalletCurrencyPolicySchema,
  startWalletServicingSchema,
  endWalletServicingSchema,
  quoteWalletTransferSchema,
  confirmWalletTransferSchema,
  quoteWalletExchangeSchema,
  confirmWalletExchangeSchema,
  quoteWalletFundingSchema,
  confirmWalletFundingSchema,
  prepareWalletPaymentSchema,
  confirmWalletPaymentSchema,
  storeWalletSchema,
  storeWalletHistorySchema,
  updateStoreWalletCurrencyPolicySchema,
  startStoreWalletServicingSchema,
  endStoreWalletServicingSchema,
  quoteStoreWalletTransferSchema,
  confirmStoreWalletTransferSchema,
  quoteStoreWalletExchangeSchema,
  confirmStoreWalletExchangeSchema,
  quoteStoreWalletFundingSchema,
  confirmStoreWalletFundingSchema,
  quoteStoreWalletPayoutSchema,
  confirmStoreWalletPayoutSchema,
  prepareStoreWalletPaymentSchema,
  confirmStoreWalletPaymentSchema,
  checkoutWalletOptionsSchema,
  cancelSubscriptionRenewalSchema,
  orderPaymentsSchema,
  storeOrderPaymentsSchema,
  allocateOrderPayoutSchema,
  recordOrderWorkExpenseSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

export interface IAccountRequest {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

type WalletRequest<Data> = IAccountRequest & { data: Data };

async function request<T>(
  props: IAccountRequest,
  method: "GET" | "POST" | "PATCH",
  path: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  const url = new URL(
    `${route}/${encodeURIComponent(props.id)}${path}`,
    props.host ?? serverHost,
  );
  if (method === "GET") {
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  } else {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    ...props.options,
    credentials: "include",
    method,
    headers,
    cache: "no-store",
    body: method === "GET" ? undefined : JSON.stringify(fields),
  });
  const payload = await responsePipe<{ data: T }>({ res });
  if (!payload) throw new Error("Missing wallet response");
  return payload.data;
}
export function wallets(props: IAccountRequest) {
  return request<IWalletOverview>(props, "GET", walletPaths.wallets);
}
export function createWallet(
  props: WalletRequest<z.input<typeof createWalletSchema>>,
) {
  const fields = createWalletSchema.parse(props.data);
  return request<IWalletResults["create"]>(
    props,
    "POST",
    `/billing-module/wallets`,
    fields,
  );
}
export function storeWallets(
  props: WalletRequest<z.input<typeof storeWalletsSchema>>,
) {
  const { storeId, ...fields } = storeWalletsSchema.parse(props.data);
  return request<IWalletResults["storeWallets"]>(
    props,
    "GET",
    walletPaths.storeWallets({ storeId }),
    fields,
  );
}
export function storeWalletAssignments(
  props: WalletRequest<z.input<typeof storeWalletAssignmentsSchema>>,
) {
  const { storeId, ...fields } = storeWalletAssignmentsSchema.parse(props.data);
  return request<IWalletResults["storeAccounts"]>(
    props,
    "GET",
    walletPaths.storeWalletAssignments({ storeId }),
    fields,
  );
}
export function createStoreRevenueAccount(
  props: WalletRequest<z.input<typeof createStoreRevenueAccountSchema>>,
) {
  const { storeId, ...fields } = createStoreRevenueAccountSchema.parse(
    props.data,
  );
  return request<IWalletResults["createStoreRevenueAccount"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/revenue-accounts`,
    fields,
  );
}
export function assignStoreWallet(
  props: WalletRequest<z.input<typeof assignStoreWalletSchema>>,
) {
  const { storeId, ...fields } = assignStoreWalletSchema.parse(props.data);
  return request<IWalletResults["assign"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallet-assignments`,
    fields,
  );
}
export function endStoreWalletAssignment(
  props: WalletRequest<z.input<typeof endStoreWalletAssignmentSchema>>,
) {
  const { storeId, assignmentId, ...fields } =
    endStoreWalletAssignmentSchema.parse(props.data);
  return request<IWalletResults["endAssignment"]>(
    props,
    "PATCH",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallet-assignments/${encodeURIComponent(assignmentId)}/end`,
    fields,
  );
}
export function publishOfferPrice(
  props: WalletRequest<z.input<typeof publishOfferPriceSchema>>,
) {
  const { storeId, offerId, ...fields } = publishOfferPriceSchema.parse(
    props.data,
  );
  return request<IWalletResults["publish"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/offers/${encodeURIComponent(offerId)}/prices`,
    fields,
  );
}
export function offerPriceHistory(
  props: WalletRequest<z.input<typeof offerPriceHistorySchema>>,
) {
  const { storeId, offerId, ...fields } = offerPriceHistorySchema.parse(
    props.data,
  );
  return request<IWalletResults["priceHistory"]>(
    props,
    "GET",
    walletPaths.offerPriceHistory({ storeId, offerId }),
    fields,
  );
}
export function wallet(props: WalletRequest<z.input<typeof walletSchema>>) {
  const { walletId, ...fields } = walletSchema.parse(props.data);
  return request<IAccountWallet>(
    props,
    "GET",
    walletPaths.wallet({ walletId }),
    fields,
  );
}
export function walletHistory(
  props: WalletRequest<z.input<typeof walletHistorySchema>>,
) {
  const { walletId, ...fields } = walletHistorySchema.parse(props.data);
  return request<IWalletResults["history"]>(
    props,
    "GET",
    walletPaths.walletHistory({ walletId }),
    fields,
  );
}
export function updateWalletCurrencyPolicy(
  props: WalletRequest<z.input<typeof updateWalletCurrencyPolicySchema>>,
) {
  const { walletId, ...fields } = updateWalletCurrencyPolicySchema.parse(
    props.data,
  );
  return request<IWalletResults["policy"]>(
    props,
    "PATCH",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/currency-policy`,
    fields,
  );
}
export function startWalletServicing(
  props: WalletRequest<z.input<typeof startWalletServicingSchema>>,
) {
  const { walletId, ...fields } = startWalletServicingSchema.parse(props.data);
  return request<IWalletResults["assign"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/servicing`,
    fields,
  );
}
export function endWalletServicing(
  props: WalletRequest<z.input<typeof endWalletServicingSchema>>,
) {
  const { walletId, assignmentId, ...fields } = endWalletServicingSchema.parse(
    props.data,
  );
  return request<IWalletResults["endAssignment"]>(
    props,
    "PATCH",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/servicing/${encodeURIComponent(assignmentId)}/end`,
    fields,
  );
}
export function quoteWalletTransfer(
  props: WalletRequest<z.input<typeof quoteWalletTransferSchema>>,
) {
  const { walletId, ...fields } = quoteWalletTransferSchema.parse(props.data);
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/transfers/quote`,
    fields,
  );
}
export function confirmWalletTransfer(
  props: WalletRequest<z.input<typeof confirmWalletTransferSchema>>,
) {
  const { walletId, ...fields } = confirmWalletTransferSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/transfers/confirm`,
    fields,
  );
}
export function quoteWalletExchange(
  props: WalletRequest<z.input<typeof quoteWalletExchangeSchema>>,
) {
  const { walletId, ...fields } = quoteWalletExchangeSchema.parse(props.data);
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/exchanges/quote`,
    fields,
  );
}
export function confirmWalletExchange(
  props: WalletRequest<z.input<typeof confirmWalletExchangeSchema>>,
) {
  const { walletId, ...fields } = confirmWalletExchangeSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/exchanges/confirm`,
    fields,
  );
}
export function quoteWalletFunding(
  props: WalletRequest<z.input<typeof quoteWalletFundingSchema>>,
) {
  const { walletId, fundingStoreId, ...fields } =
    quoteWalletFundingSchema.parse(props.data);
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/store-funding/${encodeURIComponent(fundingStoreId)}/quote`,
    fields,
  );
}
export function confirmWalletFunding(
  props: WalletRequest<z.input<typeof confirmWalletFundingSchema>>,
) {
  const { walletId, fundingStoreId, ...fields } =
    confirmWalletFundingSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/store-funding/${encodeURIComponent(fundingStoreId)}/confirm`,
    fields,
  );
}
export function prepareWalletPayment(
  props: WalletRequest<z.input<typeof prepareWalletPaymentSchema>>,
) {
  const { walletId, orderId, ...fields } = prepareWalletPaymentSchema.parse(
    props.data,
  );
  return request<IWalletResults["preparePayment"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/orders/${encodeURIComponent(orderId)}/payments/prepare`,
    fields,
  );
}
export function confirmWalletPayment(
  props: WalletRequest<z.input<typeof confirmWalletPaymentSchema>>,
) {
  const { walletId, orderId, ...fields } = confirmWalletPaymentSchema.parse(
    props.data,
  );
  return request<IWalletResults["pay"]>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(walletId)}/orders/${encodeURIComponent(orderId)}/payments/confirm`,
    fields,
  );
}
export function storeWallet(
  props: WalletRequest<z.input<typeof storeWalletSchema>>,
) {
  const { storeId, walletId, ...fields } = storeWalletSchema.parse(props.data);
  return request<IAccountWallet>(
    props,
    "GET",
    walletPaths.storeWallet({ storeId, walletId }),
    fields,
  );
}
export function storeWalletHistory(
  props: WalletRequest<z.input<typeof storeWalletHistorySchema>>,
) {
  const { storeId, walletId, ...fields } = storeWalletHistorySchema.parse(
    props.data,
  );
  return request<IWalletResults["history"]>(
    props,
    "GET",
    walletPaths.storeWalletHistory({ storeId, walletId }),
    fields,
  );
}
export function updateStoreWalletCurrencyPolicy(
  props: WalletRequest<z.input<typeof updateStoreWalletCurrencyPolicySchema>>,
) {
  const { storeId, walletId, ...fields } =
    updateStoreWalletCurrencyPolicySchema.parse(props.data);
  return request<IWalletResults["policy"]>(
    props,
    "PATCH",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/currency-policy`,
    fields,
  );
}
export function startStoreWalletServicing(
  props: WalletRequest<z.input<typeof startStoreWalletServicingSchema>>,
) {
  const { storeId, walletId, ...fields } =
    startStoreWalletServicingSchema.parse(props.data);
  return request<IWalletResults["assign"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/servicing`,
    fields,
  );
}
export function endStoreWalletServicing(
  props: WalletRequest<z.input<typeof endStoreWalletServicingSchema>>,
) {
  const { storeId, walletId, assignmentId, ...fields } =
    endStoreWalletServicingSchema.parse(props.data);
  return request<IWalletResults["endAssignment"]>(
    props,
    "PATCH",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/servicing/${encodeURIComponent(assignmentId)}/end`,
    fields,
  );
}
export function quoteStoreWalletTransfer(
  props: WalletRequest<z.input<typeof quoteStoreWalletTransferSchema>>,
) {
  const { storeId, walletId, ...fields } = quoteStoreWalletTransferSchema.parse(
    props.data,
  );
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/transfers/quote`,
    fields,
  );
}
export function confirmStoreWalletTransfer(
  props: WalletRequest<z.input<typeof confirmStoreWalletTransferSchema>>,
) {
  const { storeId, walletId, ...fields } =
    confirmStoreWalletTransferSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/transfers/confirm`,
    fields,
  );
}
export function quoteStoreWalletExchange(
  props: WalletRequest<z.input<typeof quoteStoreWalletExchangeSchema>>,
) {
  const { storeId, walletId, ...fields } = quoteStoreWalletExchangeSchema.parse(
    props.data,
  );
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/exchanges/quote`,
    fields,
  );
}
export function confirmStoreWalletExchange(
  props: WalletRequest<z.input<typeof confirmStoreWalletExchangeSchema>>,
) {
  const { storeId, walletId, ...fields } =
    confirmStoreWalletExchangeSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/exchanges/confirm`,
    fields,
  );
}
export function quoteStoreWalletFunding(
  props: WalletRequest<z.input<typeof quoteStoreWalletFundingSchema>>,
) {
  const { storeId, walletId, fundingStoreId, ...fields } =
    quoteStoreWalletFundingSchema.parse(props.data);
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/store-funding/${encodeURIComponent(fundingStoreId)}/quote`,
    fields,
  );
}
export function confirmStoreWalletFunding(
  props: WalletRequest<z.input<typeof confirmStoreWalletFundingSchema>>,
) {
  const { storeId, walletId, fundingStoreId, ...fields } =
    confirmStoreWalletFundingSchema.parse(props.data);
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/store-funding/${encodeURIComponent(fundingStoreId)}/confirm`,
    fields,
  );
}
export function quoteStoreWalletPayout(
  props: WalletRequest<z.input<typeof quoteStoreWalletPayoutSchema>>,
) {
  const { storeId, walletId, ...fields } = quoteStoreWalletPayoutSchema.parse(
    props.data,
  );
  return request<IWalletResults["quote"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/payouts/quote`,
    fields,
  );
}
export function confirmStoreWalletPayout(
  props: WalletRequest<z.input<typeof confirmStoreWalletPayoutSchema>>,
) {
  const { storeId, walletId, ...fields } = confirmStoreWalletPayoutSchema.parse(
    props.data,
  );
  return request<IWalletResults["confirm"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/payouts/confirm`,
    fields,
  );
}
export function prepareStoreWalletPayment(
  props: WalletRequest<z.input<typeof prepareStoreWalletPaymentSchema>>,
) {
  const { storeId, walletId, orderId, ...fields } =
    prepareStoreWalletPaymentSchema.parse(props.data);
  return request<IWalletResults["preparePayment"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/orders/${encodeURIComponent(orderId)}/payments/prepare`,
    fields,
  );
}
export function confirmStoreWalletPayment(
  props: WalletRequest<z.input<typeof confirmStoreWalletPaymentSchema>>,
) {
  const { storeId, walletId, orderId, ...fields } =
    confirmStoreWalletPaymentSchema.parse(props.data);
  return request<IWalletResults["pay"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/billing-module/wallets/${encodeURIComponent(walletId)}/orders/${encodeURIComponent(orderId)}/payments/confirm`,
    fields,
  );
}
export function checkoutWalletOptions(
  props: WalletRequest<z.input<typeof checkoutWalletOptionsSchema>>,
) {
  const { orderId, ...fields } = checkoutWalletOptionsSchema.parse(props.data);
  return request<IWalletResults["checkoutOptions"]>(
    props,
    "GET",
    walletPaths.checkoutWalletOptions({ orderId }),
    fields,
  );
}
export function cancelSubscriptionRenewal(
  props: WalletRequest<z.input<typeof cancelSubscriptionRenewalSchema>>,
) {
  const { orderId, ...fields } = cancelSubscriptionRenewalSchema.parse(
    props.data,
  );
  return request<IWalletResults["cancelSubscriptionRenewal"]>(
    props,
    "POST",
    `/ecommerce-module/orders/${encodeURIComponent(orderId)}/subscription-renewal/cancel`,
    fields,
  );
}
export function orderPayments(
  props: WalletRequest<z.input<typeof orderPaymentsSchema>>,
) {
  const { orderId, ...fields } = orderPaymentsSchema.parse(props.data);
  return request<IWalletResults["orderPayments"]>(
    props,
    "GET",
    walletPaths.orderPayments({ orderId }),
    fields,
  );
}
export function storeOrderPayments(
  props: WalletRequest<z.input<typeof storeOrderPaymentsSchema>>,
) {
  const { storeId, orderId, ...fields } = storeOrderPaymentsSchema.parse(
    props.data,
  );
  return request<IWalletResults["orderPayments"]>(
    props,
    "GET",
    walletPaths.storeOrderPayments({ storeId, orderId }),
    fields,
  );
}
export function allocateOrderPayout(
  props: WalletRequest<z.input<typeof allocateOrderPayoutSchema>>,
) {
  const { storeId, orderId, ...fields } = allocateOrderPayoutSchema.parse(
    props.data,
  );
  return request<IWalletResults["allocate"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/payout-allocations`,
    fields,
  );
}
export function recordOrderWorkExpense(
  props: WalletRequest<z.input<typeof recordOrderWorkExpenseSchema>>,
) {
  const { storeId, orderId, ...fields } = recordOrderWorkExpenseSchema.parse(
    props.data,
  );
  return request<IWalletResults["allocate"]>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/work-expenses`,
    fields,
  );
}
