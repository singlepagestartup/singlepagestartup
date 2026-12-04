export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";

export const route = "/api/billing/transactions-to-transactions";
export const adminRecordsRoute = `${route}/admin-records`;
