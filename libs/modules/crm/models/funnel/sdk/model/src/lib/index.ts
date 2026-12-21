export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/crm/models/funnel/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";
import type { ISelectSchema } from "@sps/crm/models/funnel/backend/repository/database";
import type { IFunnelDefinition } from "./workflow";

/** Executable configuration assembled from the linked stages. */
export interface IFunnelConfiguration extends ISelectSchema {
  definition: IFunnelDefinition;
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

export * from "./workflow";
