export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/social/relations/chats-to-ecommerce-module-orders/backend/repository/database";

export const route = "/api/social/chats-to-ecommerce-module-orders";
export const adminRecordsRoute = `${route}/admin-records`;
