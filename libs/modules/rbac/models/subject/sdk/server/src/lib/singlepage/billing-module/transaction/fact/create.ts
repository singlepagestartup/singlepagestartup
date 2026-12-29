import {
  transactionFactCreateSchema,
  type ITransactionFactCreateInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: ITransactionFactCreateInput;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const fields = transactionFactCreateSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/facts`,
    fields,
  );
}
