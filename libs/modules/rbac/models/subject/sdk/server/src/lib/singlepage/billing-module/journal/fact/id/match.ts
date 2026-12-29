import type { z } from "zod";
import {
  journalFactMatchSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalFactMatchSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const { factId, postedId, ...fields } = journalFactMatchSchema.parse(
    props.data,
  );
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/facts/${encodeURIComponent(factId)}/matches/${encodeURIComponent(postedId)}`,
    fields,
  );
}
