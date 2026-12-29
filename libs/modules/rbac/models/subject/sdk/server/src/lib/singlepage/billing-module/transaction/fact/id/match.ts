import {
  transactionFactMatchSchema,
  type ITransactionFactMatchInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleTransactionId: string;
  billingModulePostedTransactionId: string;
  data: Omit<ITransactionFactMatchInput, "factId" | "postedId">;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const { factId, postedId, ...fields } = transactionFactMatchSchema.parse({
    ...props.data,
    factId: props.billingModuleTransactionId,
    postedId: props.billingModulePostedTransactionId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/facts/${encodeURIComponent(factId)}/matches/${encodeURIComponent(postedId)}`,
    fields,
  );
}
