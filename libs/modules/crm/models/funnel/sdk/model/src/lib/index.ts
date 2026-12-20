import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import {
  selectSchema as funnelRecordSchema,
  type ISelectSchema,
} from "@sps/crm/models/funnel/backend/repository/database";

import {
  funnelBindingsSchema,
  funnelDefinitionSchema,
  type IFunnelDefinition,
  type IFunnelBindings,
} from "./workflow";

export {
  type IInsertSchema,
  insertSchema,
} from "@sps/crm/models/funnel/backend/repository/database";

export const selectSchema = funnelRecordSchema.extend({
  definition: funnelDefinitionSchema,
  bindings: funnelBindingsSchema,
});

export interface IModel extends Omit<ISelectSchema, "definition" | "bindings"> {
  definition: IFunnelDefinition;
  bindings: IFunnelBindings;
}

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/crm/funnels";
export * from "./variants";
export const adminRecordsRoute = route + "/admin-records";

export * from "./workflow";
