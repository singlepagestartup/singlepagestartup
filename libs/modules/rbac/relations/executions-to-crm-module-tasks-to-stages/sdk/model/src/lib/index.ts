export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

export const route = "/api/rbac/executions-to-crm-module-tasks-to-stages";
export const adminRecordsRoute = `${route}/admin-records`;
