import type { z } from "zod";
import {
  journalFactCreateSchema,
  type IJournalResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  data: z.input<typeof journalFactCreateSchema>;
}
export type IResult = IJournalResult;
export function action(props: IProps): Promise<IResult> {
  const fields = journalFactCreateSchema.parse(props.data);
  return request<IResult>(
    props,
    "POST",
    `/billing-module/journal/facts`,
    fields,
  );
}
