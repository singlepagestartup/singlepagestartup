"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  route,
  walletPaths,
} from "@sps/rbac/models/subject/sdk/model";
import {
  queryClient,
  subscription,
  consistencyQueryKey,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
type IAccountRequest = Parameters<typeof api.wallets>[0];

function authorized<T extends IAccountRequest>(props: T, signal?: AbortSignal) {
  return {
    ...props,
    host: props.host ?? clientHost,
    options: {
      ...props.options,
      signal: signal ?? props.options?.signal,
      headers: saturateHeaders(props.options?.headers),
    },
  };
}

const accessTopics = [
  "rbac.subjects-to-ecommerce-module-stores",
  "ecommerce.stores",
  "ecommerce.stores-to-billing-module-wallets",
  "ecommerce.stores-to-billing-module-wallets-to-billing-module-currencies",
  "rbac.subjects-to-billing-module-wallets",
  "rbac.roles",
  "rbac.subjects-to-roles",
  "rbac.permissions",
  "rbac.roles-to-permissions",
  "rbac.subjects",
];
const ledgerTopics = [
  "billing.currencies",
  "billing.wallets",
  "billing.wallets-to-currencies",
  "billing.transactions",
  "billing.transactions-to-wallets",
  "rbac.subjects-to-billing-module-transactions",
  "rbac.executions-to-billing-module-transactions",
  "rbac.executions-to-crm-module-tasks-to-stages",
  "billing.transactions-to-transactions",
  "ecommerce.stores-to-products",
];
const paymentTopics = [
  ...ledgerTopics,
  "ecommerce.orders",
  "ecommerce.orders-to-products",
  "billing.invoices",
  "ecommerce.orders-to-billing-module-transactions",
  "rbac.subjects-to-ecommerce-module-orders",
];

function useWalletQuery<T>(
  props: IAccountRequest & { enabled?: boolean },
  path: string,
  params: Record<string, unknown> | undefined,
  topics: string[],
  read: (signal: AbortSignal) => Promise<T>,
) {
  const location = `${route}/${encodeURIComponent(props.id)}${path}`;
  const enabled = props.enabled !== false && Boolean(props.id);
  const queryKey = consistencyQueryKey(
    location,
    params,
    props.host ?? clientHost,
  );
  const result = useQuery({
    queryKey,
    enabled,
    meta: { topics: [...accessTopics, ...topics] },
    retry: (count, error) => !denied(error) && count < 2,
    queryFn: async ({ signal }) => {
      try {
        return await read(signal);
      } catch (error) {
        if (!signal.aborted && denied(error)) {
          const query = queryClient
            .getQueryCache()
            .find({ queryKey, exact: true });
          query?.setState({ data: undefined, dataUpdatedAt: 0 });
        }
        throw error;
      }
    },
  });
  useEffect(() => {
    if (!enabled) return;
    return subscription(location, queryClient);
  }, [enabled, location]);
  if (
    !enabled ||
    denied(result.error) ||
    (!result.isFetchedAfterMount && result.isFetching)
  )
    return { ...result, data: undefined };
  return result;
}

function denied(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status === 401 || status === 403;
}
async function mutate<T>(id: string, run: () => Promise<T>, refresh = true) {
  const subject = `${route}/${encodeURIComponent(id)}`;
  const accounts = [
    subject + "/billing-module/wallets",
    subject + "/ecommerce-module/stores",
    subject + "/ecommerce-module/orders",
  ];
  try {
    const result = await run();
    if (refresh)
      await Promise.all(
        accounts.map((path) => invalidateRouteQueries(queryClient, path)),
      );
    return result;
  } catch (error) {
    if (denied(error)) {
      await Promise.all(
        accounts.map((path) =>
          queryClient.resetQueries({
            predicate: ({ queryKey }) =>
              typeof queryKey[0] === "string" && queryKey[0].startsWith(path),
          }),
        ),
      );
    }
    throw error;
  }
}
export const wallets = function useWallets(
  props: Parameters<typeof api.wallets>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.wallets,
    undefined,
    ledgerTopics,
    (signal) => api.wallets(authorized(props, signal)),
  );
};
export const createWallet = function (
  props: Parameters<typeof api.createWallet>[0],
) {
  return mutate(props.id, () => api.createWallet(authorized(props)));
};
export const storeWallets = function useStoreWallets(
  props: Parameters<typeof api.storeWallets>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.storeWallets(props.data),
    undefined,
    ledgerTopics,
    (signal) => api.storeWallets(authorized(props, signal)),
  );
};
export const storeWalletAssignments = function useStoreWalletAssignments(
  props: Parameters<typeof api.storeWalletAssignments>[0] & {
    enabled?: boolean;
  },
) {
  return useWalletQuery(
    props,
    walletPaths.storeWalletAssignments(props.data),
    undefined,
    ledgerTopics,
    (signal) => api.storeWalletAssignments(authorized(props, signal)),
  );
};
export const createStoreRevenueAccount = function (
  props: Parameters<typeof api.createStoreRevenueAccount>[0],
) {
  return mutate(props.id, () =>
    api.createStoreRevenueAccount(authorized(props)),
  );
};
export const assignStoreWallet = function (
  props: Parameters<typeof api.assignStoreWallet>[0],
) {
  return mutate(props.id, () => api.assignStoreWallet(authorized(props)));
};
export const endStoreWalletAssignment = function (
  props: Parameters<typeof api.endStoreWalletAssignment>[0],
) {
  return mutate(props.id, () =>
    api.endStoreWalletAssignment(authorized(props)),
  );
};
export const publishOfferPrice = function (
  props: Parameters<typeof api.publishOfferPrice>[0],
) {
  return mutate(props.id, () => api.publishOfferPrice(authorized(props)));
};
export const offerPriceHistory = function useOfferPriceHistory(
  props: Parameters<typeof api.offerPriceHistory>[0] & { enabled?: boolean },
) {
  const { storeId, offerId, ...params } = props.data;
  return useWalletQuery(
    props,
    walletPaths.offerPriceHistory({ storeId, offerId }),
    params,
    ledgerTopics,
    (signal) => api.offerPriceHistory(authorized(props, signal)),
  );
};
export const wallet = function useWallet(
  props: Parameters<typeof api.wallet>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.wallet(props.data),
    undefined,
    ledgerTopics,
    (signal) => api.wallet(authorized(props, signal)),
  );
};
export const walletHistory = function useWalletHistory(
  props: Parameters<typeof api.walletHistory>[0] & { enabled?: boolean },
) {
  const { walletId, ...params } = props.data;
  return useWalletQuery(
    props,
    walletPaths.walletHistory({ walletId }),
    params,
    ledgerTopics,
    (signal) => api.walletHistory(authorized(props, signal)),
  );
};
export const updateWalletCurrencyPolicy = function (
  props: Parameters<typeof api.updateWalletCurrencyPolicy>[0],
) {
  return mutate(props.id, () =>
    api.updateWalletCurrencyPolicy(authorized(props)),
  );
};
export const startWalletServicing = function (
  props: Parameters<typeof api.startWalletServicing>[0],
) {
  return mutate(props.id, () => api.startWalletServicing(authorized(props)));
};
export const endWalletServicing = function (
  props: Parameters<typeof api.endWalletServicing>[0],
) {
  return mutate(props.id, () => api.endWalletServicing(authorized(props)));
};
export const quoteWalletTransfer = function (
  props: Parameters<typeof api.quoteWalletTransfer>[0],
) {
  return mutate(
    props.id,
    () => api.quoteWalletTransfer(authorized(props)),
    false,
  );
};
export const confirmWalletTransfer = function (
  props: Parameters<typeof api.confirmWalletTransfer>[0],
) {
  return mutate(props.id, () => api.confirmWalletTransfer(authorized(props)));
};
export const quoteWalletExchange = function (
  props: Parameters<typeof api.quoteWalletExchange>[0],
) {
  return mutate(
    props.id,
    () => api.quoteWalletExchange(authorized(props)),
    false,
  );
};
export const confirmWalletExchange = function (
  props: Parameters<typeof api.confirmWalletExchange>[0],
) {
  return mutate(props.id, () => api.confirmWalletExchange(authorized(props)));
};
export const quoteWalletFunding = function (
  props: Parameters<typeof api.quoteWalletFunding>[0],
) {
  return mutate(
    props.id,
    () => api.quoteWalletFunding(authorized(props)),
    false,
  );
};
export const confirmWalletFunding = function (
  props: Parameters<typeof api.confirmWalletFunding>[0],
) {
  return mutate(props.id, () => api.confirmWalletFunding(authorized(props)));
};
export const prepareWalletPayment = function (
  props: Parameters<typeof api.prepareWalletPayment>[0],
) {
  return mutate(
    props.id,
    () => api.prepareWalletPayment(authorized(props)),
    false,
  );
};
export const confirmWalletPayment = function (
  props: Parameters<typeof api.confirmWalletPayment>[0],
) {
  return mutate(props.id, () => api.confirmWalletPayment(authorized(props)));
};
export const storeWallet = function useStoreWallet(
  props: Parameters<typeof api.storeWallet>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.storeWallet(props.data),
    undefined,
    ledgerTopics,
    (signal) => api.storeWallet(authorized(props, signal)),
  );
};
export const storeWalletHistory = function useStoreWalletHistory(
  props: Parameters<typeof api.storeWalletHistory>[0] & { enabled?: boolean },
) {
  const { storeId, walletId, ...params } = props.data;
  return useWalletQuery(
    props,
    walletPaths.storeWalletHistory({ storeId, walletId }),
    params,
    ledgerTopics,
    (signal) => api.storeWalletHistory(authorized(props, signal)),
  );
};
export const updateStoreWalletCurrencyPolicy = function (
  props: Parameters<typeof api.updateStoreWalletCurrencyPolicy>[0],
) {
  return mutate(props.id, () =>
    api.updateStoreWalletCurrencyPolicy(authorized(props)),
  );
};
export const startStoreWalletServicing = function (
  props: Parameters<typeof api.startStoreWalletServicing>[0],
) {
  return mutate(props.id, () =>
    api.startStoreWalletServicing(authorized(props)),
  );
};
export const endStoreWalletServicing = function (
  props: Parameters<typeof api.endStoreWalletServicing>[0],
) {
  return mutate(props.id, () => api.endStoreWalletServicing(authorized(props)));
};
export const quoteStoreWalletTransfer = function (
  props: Parameters<typeof api.quoteStoreWalletTransfer>[0],
) {
  return mutate(
    props.id,
    () => api.quoteStoreWalletTransfer(authorized(props)),
    false,
  );
};
export const confirmStoreWalletTransfer = function (
  props: Parameters<typeof api.confirmStoreWalletTransfer>[0],
) {
  return mutate(props.id, () =>
    api.confirmStoreWalletTransfer(authorized(props)),
  );
};
export const quoteStoreWalletExchange = function (
  props: Parameters<typeof api.quoteStoreWalletExchange>[0],
) {
  return mutate(
    props.id,
    () => api.quoteStoreWalletExchange(authorized(props)),
    false,
  );
};
export const confirmStoreWalletExchange = function (
  props: Parameters<typeof api.confirmStoreWalletExchange>[0],
) {
  return mutate(props.id, () =>
    api.confirmStoreWalletExchange(authorized(props)),
  );
};
export const quoteStoreWalletFunding = function (
  props: Parameters<typeof api.quoteStoreWalletFunding>[0],
) {
  return mutate(
    props.id,
    () => api.quoteStoreWalletFunding(authorized(props)),
    false,
  );
};
export const confirmStoreWalletFunding = function (
  props: Parameters<typeof api.confirmStoreWalletFunding>[0],
) {
  return mutate(props.id, () =>
    api.confirmStoreWalletFunding(authorized(props)),
  );
};
export const quoteStoreWalletPayout = function (
  props: Parameters<typeof api.quoteStoreWalletPayout>[0],
) {
  return mutate(
    props.id,
    () => api.quoteStoreWalletPayout(authorized(props)),
    false,
  );
};
export const confirmStoreWalletPayout = function (
  props: Parameters<typeof api.confirmStoreWalletPayout>[0],
) {
  return mutate(props.id, () =>
    api.confirmStoreWalletPayout(authorized(props)),
  );
};
export const prepareStoreWalletPayment = function (
  props: Parameters<typeof api.prepareStoreWalletPayment>[0],
) {
  return mutate(
    props.id,
    () => api.prepareStoreWalletPayment(authorized(props)),
    false,
  );
};
export const confirmStoreWalletPayment = function (
  props: Parameters<typeof api.confirmStoreWalletPayment>[0],
) {
  return mutate(props.id, () =>
    api.confirmStoreWalletPayment(authorized(props)),
  );
};
export const checkoutWalletOptions = function useCheckoutWalletOptions(
  props: Parameters<typeof api.checkoutWalletOptions>[0] & {
    enabled?: boolean;
  },
) {
  const { orderId, ...params } = props.data;
  return useWalletQuery(
    props,
    walletPaths.checkoutWalletOptions({ orderId }),
    params,
    paymentTopics,
    (signal) => api.checkoutWalletOptions(authorized(props, signal)),
  );
};
export const cancelSubscriptionRenewal = function (
  props: Parameters<typeof api.cancelSubscriptionRenewal>[0],
) {
  return mutate(props.id, () =>
    api.cancelSubscriptionRenewal(authorized(props)),
  );
};
export const orderPayments = function useOrderPayments(
  props: Parameters<typeof api.orderPayments>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.orderPayments(props.data),
    undefined,
    paymentTopics,
    (signal) => api.orderPayments(authorized(props, signal)),
  );
};
export const storeOrderPayments = function useStoreOrderPayments(
  props: Parameters<typeof api.storeOrderPayments>[0] & { enabled?: boolean },
) {
  return useWalletQuery(
    props,
    walletPaths.storeOrderPayments(props.data),
    undefined,
    paymentTopics,
    (signal) => api.storeOrderPayments(authorized(props, signal)),
  );
};
export const allocateOrderPayout = function (
  props: Parameters<typeof api.allocateOrderPayout>[0],
) {
  return mutate(props.id, () => api.allocateOrderPayout(authorized(props)));
};
export const recordOrderWorkExpense = function (
  props: Parameters<typeof api.recordOrderWorkExpense>[0],
) {
  return mutate(props.id, () => api.recordOrderWorkExpense(authorized(props)));
};
