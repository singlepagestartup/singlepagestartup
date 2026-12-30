import {
  transactionPlanFulfilSchema,
  type ITransactionPlanFulfilInput,
  type ITransactionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleTransactionId: string;
  billingModuleSourceTransactionId: string;
  data: Omit<ITransactionPlanFulfilInput, "planId" | "transactionId">;
}
export type IResult = ITransactionResult;
export function action(props: IProps): Promise<IResult> {
  const { planId, transactionId, ...fields } =
    transactionPlanFulfilSchema.parse({
      ...props.data,
      planId: props.billingModuleTransactionId,
      transactionId: props.billingModuleSourceTransactionId,
    });
  return request<IResult>(
    props,
    "POST",
    `/billing-module/transactions/plans/${encodeURIComponent(planId)}/fulfilments/${encodeURIComponent(transactionId)}`,
    fields,
  );
}
