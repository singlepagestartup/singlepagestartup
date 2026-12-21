import { api } from "./startup";

export * from "./startup";

export const useAdminRecord = api.findAdminRecord;
