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
import { authorized, mutate } from "../../../../wallet-accounts";
export type IProps =
  IServerProps["IBillingModuleWalletFindByIdNegativeBalancePolicyUpdateProps"];
export function action(props: IProps) {
  return mutate(props.id, async () => {
    const result =
      await api.billingModuleWalletFindByIdNegativeBalancePolicyUpdate(
        authorized(props),
      );
    await invalidateRouteQueries(queryClient, walletRoute);
    return result;
  });
}
export type IResult = ReturnType<typeof action>;
