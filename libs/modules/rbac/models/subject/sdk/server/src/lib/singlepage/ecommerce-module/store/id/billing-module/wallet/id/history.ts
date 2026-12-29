import type { z } from "zod";
import {
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryPath,
  type IWalletResults,
  storeWalletHistorySchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  params?: Omit<
    z.input<typeof storeWalletHistorySchema>,
    "storeId" | "walletId"
  >;
}
export type IResult = IWalletResults["history"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    ...fields
  } = storeWalletHistorySchema.parse({
    ...props.params,
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryPath(props),
    fields,
  );
}
