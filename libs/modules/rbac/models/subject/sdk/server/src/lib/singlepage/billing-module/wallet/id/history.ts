import type { z } from "zod";
import {
  billingModuleWalletFindByIdHistoryPath,
  type IWalletResults,
  walletHistorySchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  params?: Omit<z.input<typeof walletHistorySchema>, "walletId">;
}
export type IResult = IWalletResults["history"];
export function action(props: IProps): Promise<IResult> {
  const { walletId: _walletId, ...fields } = walletHistorySchema.parse({
    ...props.params,
    walletId: props.billingModuleWalletId,
  });
  return request<IResult>(
    props,
    "GET",
    billingModuleWalletFindByIdHistoryPath(props),
    fields,
  );
}
