import { api } from "./startup";

export * from "./startup";

export const useAdminRecords = api.findAdminRecords;
export const useDeleteAdminRecord = api.deleteAdminRecord;
