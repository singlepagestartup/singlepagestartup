"use client";

import {
  api as parentApi,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "../singlepage";
export { Provider, queryClient } from "../singlepage";

export type IProps = IParentProps & {};

export type IResult = IParentResult & {};

export const api = {
  ...parentApi,
};

export const useAdminRecords = api.findAdminRecords;
export const useUpdateAdminRecord = api.updateAdminRecord;
export const useDeleteAdminRecord = api.deleteAdminRecord;
