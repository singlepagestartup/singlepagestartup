"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { authorized, mutate } from "../../../../wallet-accounts";
export type IProps =
  IServerProps["IBillingModuleTransactionFindByIdPlanFulfilProps"];
export function action(props: IProps) {
  return mutate(props.id, () =>
    api.billingModuleTransactionFindByIdPlanFulfil(authorized(props)),
  );
}
export type IResult = ReturnType<typeof action>;
