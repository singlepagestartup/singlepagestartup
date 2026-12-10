export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";

export const route = "/api/rbac/executions-to-social-module-messages";
export const adminRecordsRoute = `${route}/admin-records`;
