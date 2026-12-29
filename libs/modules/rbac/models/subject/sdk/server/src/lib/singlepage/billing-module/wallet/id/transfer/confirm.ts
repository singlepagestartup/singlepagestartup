import type { z } from "zod";
import {
  type IWalletResults,
  confirmWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  data: Omit<z.input<typeof confirmWalletTransferSchema>, "walletId">;
}
export type IResult = IWalletResults["confirm"];
export function action(props: IProps): Promise<IResult> {
  const { walletId: _walletId, ...fields } = confirmWalletTransferSchema.parse({
    ...props.data,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/transfers/confirm`,
    fields,
  );
}
