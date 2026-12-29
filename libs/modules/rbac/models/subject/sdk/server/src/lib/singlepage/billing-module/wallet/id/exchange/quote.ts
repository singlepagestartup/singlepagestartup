import type { z } from "zod";
import {
  type IWalletResults,
  quoteWalletExchangeSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  data: Omit<z.input<typeof quoteWalletExchangeSchema>, "walletId">;
}
export type IResult = IWalletResults["quote"];
export function action(props: IProps): Promise<IResult> {
  const { walletId: _walletId, ...fields } = quoteWalletExchangeSchema.parse({
    ...props.data,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/exchanges/quote`,
    fields,
  );
}
