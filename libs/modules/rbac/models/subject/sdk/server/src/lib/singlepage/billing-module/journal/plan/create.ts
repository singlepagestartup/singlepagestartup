import type { z } from "zod";
import {
  journalPlanCreateSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalPlanCreateSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const fields = journalPlanCreateSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/plans`,
    fields,
  );
}
