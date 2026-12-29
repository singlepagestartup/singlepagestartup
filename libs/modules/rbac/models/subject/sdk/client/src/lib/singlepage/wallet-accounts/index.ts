"use client";
import { useEffect } from "react";
import { useQuery, type Query } from "@tanstack/react-query";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  queryClient,
  subscription,
  consistencyQueryKey,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
type IAccountRequest = Parameters<typeof api.billingModuleWalletFind>[0];

export function authorized<T extends IAccountRequest>(
  props: T,
  signal?: AbortSignal,
) {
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
export const ledgerTopics = [
  "billing.currencies",
  "billing.wallets",
  "billing.wallets-to-currencies",
  "billing.transactions",
  "billing.transactions-to-wallets",
  "rbac.subjects-to-billing-module-transactions",
  "rbac.executions-to-billing-module-transactions",
  "rbac.executions-to-crm-module-tasks-to-stages",
  "billing.transactions-to-transactions",
  "billing.transactions-to-currencies",
  "ecommerce.stores-to-products-to-attributes",
  "ecommerce.attributes",
  "ecommerce.attributes-to-billing-module-currencies",
  "ecommerce.stores-to-products",
];
export const paymentTopics = [
  ...ledgerTopics,
  "ecommerce.orders",
  "ecommerce.orders-to-products",
  "billing.invoices",
  "billing.payment-intents",
  "ecommerce.orders-to-billing-module-payment-intents",
  "ecommerce.stores-to-orders",
  "ecommerce.orders-to-billing-module-transactions",
  "rbac.subjects-to-ecommerce-module-orders",
];

export function useWalletQuery<T>(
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
    meta: { walletAccount: true, topics: [...accessTopics, ...topics] },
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
export async function mutate<T>(
  id: string,
  run: () => Promise<T>,
  refresh = true,
) {
  const subject = `${route}/${encodeURIComponent(id)}`;
  // A transfer can affect another store whose ID is absent from the request.
  const inScope = ({ queryKey, meta }: Query) =>
    meta?.walletAccount === true &&
    typeof queryKey[0] === "string" &&
    queryKey[0].startsWith(subject + "/");
  try {
    const result = await run();
    if (refresh) {
      const paths = new Set(
        queryClient
          .getQueryCache()
          .findAll({ predicate: inScope })
          .map(({ queryKey }) => String(queryKey[0])),
      );
      await Promise.all(
        [...paths].map((path) => invalidateRouteQueries(queryClient, path)),
      );
    }
    return result;
  } catch (error) {
    if (denied(error)) {
      await queryClient.resetQueries({ predicate: inScope });
    }
    throw error;
  }
}
