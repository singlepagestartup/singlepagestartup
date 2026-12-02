export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-work-attempts/backend/repository/database";

export const route = "/api/rbac/subjects-to-work-attempts";
export const adminRecordsRoute = `${route}/admin-records`;
