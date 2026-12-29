import type { z } from "zod";
import {
  type IWalletResults,
  updateWalletNegativeBalancePolicySchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  data: Omit<
    z.input<typeof updateWalletNegativeBalancePolicySchema>,
    "walletId"
  >;
}
export type IResult = IWalletResults["negativeBalancePolicy"];
export function action(props: IProps): Promise<IResult> {
  const { walletId: _walletId, ...fields } =
    updateWalletNegativeBalancePolicySchema.parse({
      ...props.data,
      walletId: props.billingModuleWalletId,
    });
  return request<IResult>(
    props,
    "PATCH",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/negative-balance-policy`,
    fields,
  );
}
