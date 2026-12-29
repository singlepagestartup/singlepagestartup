import type { z } from "zod";
import {
  type IWalletResults,
  startStoreWalletServicingSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  data: Omit<
    z.input<typeof startStoreWalletServicingSchema>,
    "storeId" | "walletId"
  >;
}
export type IResult = IWalletResults["assign"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    ...fields
  } = startStoreWalletServicingSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/servicing`,
    fields,
  );
}
