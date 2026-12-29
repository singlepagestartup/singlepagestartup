import type { z } from "zod";
import {
  type IWalletResults,
  updateWalletCurrencyPolicySchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  data: Omit<z.input<typeof updateWalletCurrencyPolicySchema>, "walletId">;
}
export type IResult = IWalletResults["policy"];
export function action(props: IProps): Promise<IResult> {
  const { walletId: _walletId, ...fields } =
    updateWalletCurrencyPolicySchema.parse({
      ...props.data,
      walletId: props.billingModuleWalletId,
    });
  return request<IResult>(
    props,
    "PATCH",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/currency-policy`,
    fields,
  );
}
