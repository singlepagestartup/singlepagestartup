import {
  api as parentApi,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "../singlepage";

export type IProps = IParentProps & {};

export type IResult = IParentResult & {};

export const api = {
  ...parentApi,
};

export const adminRecords = api.findAdminRecords;
export const adminRecord = api.findAdminRecord;
