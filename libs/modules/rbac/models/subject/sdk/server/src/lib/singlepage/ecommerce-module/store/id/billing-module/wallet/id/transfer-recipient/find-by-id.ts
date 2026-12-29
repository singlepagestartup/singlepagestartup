import type { z } from "zod";
import {
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdPath,
  type IWalletResults,
  storeWalletTransferRecipientSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletId: string;
  billingModuleRecipientWalletId: string;
  params: Omit<
    z.input<typeof storeWalletTransferRecipientSchema>,
    "storeId" | "walletId" | "recipientWalletId"
  >;
}
export type IResult = IWalletResults["transferRecipient"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    walletId: _walletId,
    recipientWalletId: _recipientWalletId,
    ...fields
  } = storeWalletTransferRecipientSchema.parse({
    ...props.params,
    storeId: props.ecommerceModuleStoreId,
    walletId: props.billingModuleWalletId,
    recipientWalletId: props.billingModuleRecipientWalletId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdPath(
      props,
    ),
    fields,
  );
}
