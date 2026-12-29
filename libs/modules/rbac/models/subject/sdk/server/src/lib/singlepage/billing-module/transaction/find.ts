import type { z } from "zod";
import {
  transactionFindSchema,
  type ITransactionPage,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export interface IProps extends IAccountRequest {
  params?: z.input<typeof transactionFindSchema>;
}
export type IResult = ITransactionPage;
export function action(props: IProps): Promise<IResult> {
  const fields = transactionFindSchema.parse(props.params ?? {});
  return request<IResult>(props, "GET", `/billing-module/transactions`, fields);
}
