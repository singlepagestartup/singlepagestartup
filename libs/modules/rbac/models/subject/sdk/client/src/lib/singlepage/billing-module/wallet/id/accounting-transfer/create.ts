"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { route as walletRoute } from "@sps/billing/models/wallet/sdk/model";
import { route as transactionRoute } from "@sps/billing/models/transaction/sdk/model";
import { route as balancesRoute } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import { authorized, mutate } from "../../../../wallet-accounts";
export type IProps =
  IServerProps["IBillingModuleWalletFindByIdAccountingTransferCreateProps"];
export function action(props: IProps) {
  return mutate(props.id, async () => {
    const result =
      await api.billingModuleWalletFindByIdAccountingTransferCreate(
        authorized(props),
      );
    await Promise.all(
      [walletRoute, transactionRoute, balancesRoute].map((route) =>
        invalidateRouteQueries(queryClient, route),
      ),
    );
    return result;
  });
}
export type IResult = ReturnType<typeof action>;
