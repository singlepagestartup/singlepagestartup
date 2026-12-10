export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";

export const route = "/api/rbac/subjects-to-crm-module-tasks";
export const adminRecordsRoute = `${route}/admin-records`;
