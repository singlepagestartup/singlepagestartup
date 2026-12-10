export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";

export const route = "/api/billing/invoices-to-transactions";
export const adminRecordsRoute = `${route}/admin-records`;
