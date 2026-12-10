export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";

export const route = "/api/ecommerce/stores-to-crm-module-funnels";

export * from "./workflow";
