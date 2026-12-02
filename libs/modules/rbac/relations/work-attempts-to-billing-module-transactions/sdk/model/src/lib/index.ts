export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/work-attempts-to-billing-module-transactions/backend/repository/database";

export const route = "/api/rbac/work-attempts-to-billing-module-transactions";
export const adminRecordsRoute = `${route}/admin-records`;
