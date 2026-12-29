import type { z } from "zod";
import {
  journalPlanCancelSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalPlanCancelSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const { planId, ...fields } = journalPlanCancelSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/plans/${encodeURIComponent(planId)}/cancel`,
    fields,
  );
}
