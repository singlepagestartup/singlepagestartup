"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeSetEmployeeWorkWalletPath } from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../../../utils";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
    storeSetEmployeeWorkWalletPath,
  );
}
