import {
  transactionPlanCreateSchema,
  type ITransactionPlanCreateInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: ITransactionPlanCreateInput;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const fields = transactionPlanCreateSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/plans`,
    fields,
  );
}
