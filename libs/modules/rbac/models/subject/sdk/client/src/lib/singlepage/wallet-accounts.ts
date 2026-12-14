"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  route,
  isWalletRead,
  type IWalletCommand,
  type IWalletRead,
} from "@sps/rbac/models/subject/sdk/model";
import {
  queryClient,
  subscription,
  consistencyQueryKey,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import type {
  IAccountRequest,
  IWalletCommandRequest,
} from "../../../../server/src/lib/singlepage/wallet-accounts";

function authorized(props: IAccountRequest) {
  return {
    ...props,
    host: props.host ?? clientHost,
    options: {
      ...props.options,
      headers: saturateHeaders(props.options?.headers),
    },
  };
}
const path = (id: string) => `${route}/${id}/billing-module/accounts`;
const workReceiptTopics = [
  "rbac.subjects-to-billing-module-transactions",
  "rbac.executions-to-billing-module-transactions",
  "rbac.executions-to-crm-module-tasks-to-stages",
  "billing.transactions-to-transactions",
];

export function walletAccounts(props: IAccountRequest & { enabled?: boolean }) {
  const location = path(props.id);
  const enabled = props.enabled !== false && Boolean(props.id);
  const result = useQuery({
    queryKey: consistencyQueryKey(
      location,
      undefined,
      props.host ?? clientHost,
    ),
    enabled,
    meta: {
      topics: [
        "billing.currencies",
        "billing.wallets",
        "billing.wallets-to-currencies",
        "billing.transactions",
        ...workReceiptTopics,
        "ecommerce.stores",
        "ecommerce.stores-to-products",
        "ecommerce.stores-to-billing-module-wallets",
        "rbac.subjects-to-billing-module-wallets",
      ],
    },
    queryFn: () => api.walletAccounts(authorized(props)),
    staleTime: 0,
  });
  useEffect(() => {
    if (!enabled) return;
    return subscription(location, queryClient);
  }, [enabled, location]);
  return result;
}
export async function walletCommand<C extends IWalletCommand>(
  props: IWalletCommandRequest<C>,
) {
  const result = await api.walletCommand({
    ...authorized(props),
    data: props.data,
  });
  if (
    !isWalletRead(props.data) &&
    props.data.operation !== "quote" &&
    props.data.operation !== "preparePayment"
  ) {
    await queryClient.invalidateQueries({ queryKey: [path(props.id)] });
  }
  if (props.data.operation === "cancelSubscriptionRenewal") {
    await invalidateRouteQueries(
      queryClient,
      `${route}/${props.id}/ecommerce-module/orders`,
    );
  }
  return result;
}

const readTopics = {
  history: [
    "billing.transactions",
    ...workReceiptTopics,
    "billing.transactions-to-wallets",
    "rbac.subjects-to-billing-module-wallets",
  ],
  storeAccounts: [
    "ecommerce.stores-to-billing-module-wallets",
    "ecommerce.stores-to-billing-module-wallets-to-billing-module-currencies",
    "rbac.subjects-to-ecommerce-module-stores",
  ],
  storeWallets: [
    "billing.currencies",
    "billing.wallets",
    "billing.wallets-to-currencies",
    "billing.transactions",
    "billing.transactions-to-wallets",
    "ecommerce.stores",
    "ecommerce.stores-to-billing-module-wallets",
    "ecommerce.stores-to-billing-module-wallets-to-billing-module-currencies",
    "rbac.subjects-to-billing-module-wallets",
    "rbac.subjects-to-ecommerce-module-stores",
    "rbac.roles",
    "rbac.subjects-to-roles",
  ],
  priceHistory: ["ecommerce.stores-to-products", "ecommerce.stores"],
  orderPayments: [
    "ecommerce.orders",
    "billing.transactions",
    ...workReceiptTopics,
    "billing.invoices",
    "ecommerce.orders-to-billing-module-transactions",
    "rbac.subjects-to-ecommerce-module-orders",
  ],
  checkoutOptions: [
    "ecommerce.orders",
    "ecommerce.orders-to-products",
    "billing.wallets",
    "billing.wallets-to-currencies",
    "billing.transactions",
    ...workReceiptTopics,
    "ecommerce.stores-to-products",
    "ecommerce.stores-to-billing-module-wallets",
    "rbac.subjects-to-billing-module-wallets",
  ],
} satisfies Record<IWalletRead["operation"], string[]>;

export function walletRead<C extends IWalletRead>(
  props: IWalletCommandRequest<C> & { enabled?: boolean },
) {
  const location = path(props.id);
  const enabled = props.enabled !== false && Boolean(props.id);
  useEffect(() => {
    if (!enabled) return;
    return subscription(location, queryClient);
  }, [enabled, location]);
  return useQuery({
    queryKey: consistencyQueryKey(
      location,
      props.data,
      props.host ?? clientHost,
    ),
    enabled,
    meta: { topics: readTopics[props.data.operation] },
    queryFn: () =>
      api.walletCommand({ ...authorized(props), data: props.data }),
    staleTime: 0,
  });
}
