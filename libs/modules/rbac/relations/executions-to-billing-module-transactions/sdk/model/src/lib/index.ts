export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";

export const route = "/api/rbac/executions-to-billing-module-transactions";
export const adminRecordsRoute = `${route}/admin-records`;
