"use client";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { authorized, mutate } from "../../../../../../wallet-accounts";
export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateProps"];
export function action(props: IProps) {
  return mutate(props.id, () =>
    api.ecommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreate(
      authorized(props),
    ),
  );
}
export type IResult = ReturnType<typeof action>;
