"use client";

import {
  useAdminRecords as useParentAdminRecords,
  useAdminRecord as useParentAdminRecord,
} from "../singlepage";
export { Provider } from "../singlepage";

export const useAdminRecords = useParentAdminRecords;
export const useAdminRecord = useParentAdminRecord;
