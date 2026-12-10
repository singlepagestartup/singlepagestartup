export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";

export const route = "/api/billing/transactions-to-currencies";
export const adminRecordsRoute = `${route}/admin-records`;
