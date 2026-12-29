import {
  transactionFactCorrectSchema,
  type ITransactionFactCorrectInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleTransactionId: string;
  data: Omit<ITransactionFactCorrectInput, "factId">;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const { factId, ...fields } = transactionFactCorrectSchema.parse({
    ...props.data,
    factId: props.billingModuleTransactionId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/facts/${encodeURIComponent(factId)}/corrections`,
    fields,
  );
}
