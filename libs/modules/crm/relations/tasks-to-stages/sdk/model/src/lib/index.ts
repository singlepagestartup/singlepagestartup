import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import type { ITaskEventDetail } from "./workflow";
import type { ISelectSchema } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/crm/relations/tasks-to-stages/backend/repository/database";

export interface IModel extends Omit<
  ISelectSchema,
  "externalCause" | "detail"
> {
  detail: ITaskEventDetail;
  causeId: string | null;
}

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/crm/tasks-to-stages";
export * from "./variants";

export * from "./workflow";
