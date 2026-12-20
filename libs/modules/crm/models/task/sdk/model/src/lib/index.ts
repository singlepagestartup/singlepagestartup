import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import { z } from "zod";
import {
  selectSchema as taskRecordSchema,
  type ISelectSchema,
} from "@sps/crm/models/task/backend/repository/database";

export interface ITaskParticipants {
  customerId: string;
  assigneeId: string | null;
  assignedAgentId: string | null;
  openedById: string | null;
}

export interface ITaskParticipantStore {
  getForTasks(taskIds: string[]): Promise<Map<string, ITaskParticipants>>;
  setCustomer(taskId: string, customerId: string): Promise<void>;
  setAssignee(
    taskId: string,
    assigneeId: string | null,
    retainParticipants?: boolean,
  ): Promise<void>;
  setOpenedBy(taskId: string, subjectId: string | null): Promise<void>;
  linkParticipants(taskId: string, subjectIds: string[]): Promise<void>;
  listTaskIds(filter: {
    customerId?: string;
    assigneeId?: string;
  }): Promise<string[]>;
}

export interface IModel
  extends ISelectSchema, Omit<ITaskParticipants, "openedById"> {
  funnelId: string;
  publicationId: string;
  storeId: string;
}

export interface IAdminRecord extends Omit<
  IModel,
  "funnelId" | "publicationId" | "storeId" | "customerId"
> {
  funnelId: string | null;
  publicationId: string | null;
  storeId: string | null;
  customerId: string | null;
}

export const selectSchema = taskRecordSchema.extend({
  funnelId: z.uuid(),
  publicationId: z.uuid(),
  storeId: z.uuid(),
  customerId: z.uuid(),
  assigneeId: z.uuid().nullable(),
  assignedAgentId: z.uuid().nullable(),
});

export {
  type IInsertSchema,
  insertSchema,
} from "@sps/crm/models/task/backend/repository/database";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/crm/tasks";
export * from "./variants";
export const adminRecordsRoute = route + "/admin-records";

export * from "./workflow";
