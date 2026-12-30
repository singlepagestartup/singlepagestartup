import {
  transactionPlanCompleteSchema,
  type ITransactionPlanCompleteInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleTransactionId: string;
  data: Omit<ITransactionPlanCompleteInput, "planId">;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const { planId, ...fields } = transactionPlanCompleteSchema.parse({
    ...props.data,
    planId: props.billingModuleTransactionId,
  });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/plans/${encodeURIComponent(planId)}/complete`,
    fields,
  );
}
