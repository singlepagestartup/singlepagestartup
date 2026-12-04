export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-social-module-chats/backend/repository/database";

export const route = "/api/rbac/subjects-to-social-module-chats";
export const adminRecordsRoute = `${route}/admin-records`;
