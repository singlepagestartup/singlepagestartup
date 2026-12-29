import type { z } from "zod";
import {
  billingModuleWalletFindByIdTransferRecipientFindByIdPath,
  type IWalletResults,
  walletTransferRecipientSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  billingModuleRecipientWalletId: string;
  params: Omit<
    z.input<typeof walletTransferRecipientSchema>,
    "walletId" | "recipientWalletId"
  >;
}
export type IResult = IWalletResults["transferRecipient"];
export function action(props: IProps): Promise<IResult> {
  const {
    walletId: _walletId,
    recipientWalletId: _recipientWalletId,
    ...fields
  } = walletTransferRecipientSchema.parse({
    ...props.params,
    walletId: props.billingModuleWalletId,
    recipientWalletId: props.billingModuleRecipientWalletId,
  });
  return request<IResult>(
    props,
    "GET",
    billingModuleWalletFindByIdTransferRecipientFindByIdPath(props),
    fields,
  );
}
