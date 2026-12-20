"use client";

import {
  useAdminRecords as useParentAdminRecords,
  useUpdateAdminRecord as useParentUpdateAdminRecord,
  useDeleteAdminRecord as useParentDeleteAdminRecord,
} from "../singlepage";

export const useAdminRecords = useParentAdminRecords;
export const useUpdateAdminRecord = useParentUpdateAdminRecord;
export const useDeleteAdminRecord = useParentDeleteAdminRecord;
