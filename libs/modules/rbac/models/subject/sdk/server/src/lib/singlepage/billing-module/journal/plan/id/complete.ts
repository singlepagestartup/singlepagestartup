import type { z } from "zod";
import {
  journalPlanCompleteSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalPlanCompleteSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const { planId, ...fields } = journalPlanCompleteSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/plans/${encodeURIComponent(planId)}/complete`,
    fields,
  );
}
