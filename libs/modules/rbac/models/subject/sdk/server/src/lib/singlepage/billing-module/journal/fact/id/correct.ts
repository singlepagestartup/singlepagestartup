import type { z } from "zod";
import {
  journalFactCorrectSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalFactCorrectSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const { factId, ...fields } = journalFactCorrectSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/facts/${encodeURIComponent(factId)}/corrections`,
    fields,
  );
}
