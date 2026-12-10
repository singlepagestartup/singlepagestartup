export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-executions/backend/repository/database";

export const route = "/api/rbac/subjects-to-executions";
export const adminRecordsRoute = `${route}/admin-records`;
