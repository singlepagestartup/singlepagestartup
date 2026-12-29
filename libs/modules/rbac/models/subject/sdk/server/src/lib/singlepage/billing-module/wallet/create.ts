import type { z } from "zod";
import {
  type IWalletResults,
  createWalletSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof createWalletSchema>;
}
export type IResult = IWalletResults["create"];
export function action(props: IProps): Promise<IResult> {
  const fields = createWalletSchema.parse({ ...props.data });
  return request<IResult>(props, "POST", `/billing-module/wallets`, fields);
}
