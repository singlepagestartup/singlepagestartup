import type { z } from "zod";
import {
  journalFindSchema,
  type IJournalPage,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../wallet-accounts";
export interface IProps extends IAccountRequest {
  params?: z.input<typeof journalFindSchema>;
}
export type IResult = IJournalPage;
export function action(props: IProps): Promise<IResult> {
  const fields = journalFindSchema.parse(props.params ?? {});
  return request<IResult>(props, "GET", `/billing-module/journal`, fields);
}
