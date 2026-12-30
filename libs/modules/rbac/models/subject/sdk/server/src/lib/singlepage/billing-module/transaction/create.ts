import {
  transactionCreateSchema,
  type ITransactionCreateInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: ITransactionCreateInput;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const fields = transactionCreateSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions`,
    fields,
  );
}
