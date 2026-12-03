export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/social/relations/chats-to-crm-module-tasks/backend/repository/database";

export const route = "/api/social/chats-to-crm-module-tasks";
export const adminRecordsRoute = `${route}/admin-records`;
