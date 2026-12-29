import { z } from "zod";
import type { IStoreParticipant } from "./store-employee";
import type { IOrderWorkView } from "./order-work";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import type { IChatAction } from "@sps/social/models/action/sdk/model";
import type {
  IModel as ISocialProfile,
  IProfilePresentation,
} from "@sps/social/models/profile/sdk/model";
import type { TWorkFulfillmentState } from "@sps/ecommerce/models/order/sdk/model";
import { pageInputSchema, type IPage } from "@sps/crm/models/funnel/sdk/model";
import type { IStoreFunnel as IFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import {
  getFunnelBySlugSchema,
  listFunnelsSchema,
} from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import type {
  ITaskHistoryEvent as ITaskEvent,
  TTaskStageState,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import { listTasksSchema, type ITaskWorkflow as ITask } from "./crm-task";

export const crmWorkspaceFunnelListSchema = listFunnelsSchema;
export const crmWorkspaceFunnelBySlugSchema = getFunnelBySlugSchema;

export const crmWorkspaceTaskListSchema = listTasksSchema.extend({
  includeStageNames: z.boolean().optional(),
});
export const crmWorkspaceTaskDetailSchema = pageInputSchema.extend({
  storeId: z.uuid(),
  taskId: z.uuid(),
});

export const crmWorkspaceThreadSchema = crmWorkspaceTaskDetailSchema
  .pick({ storeId: true, taskId: true })
  .extend({ chatId: z.uuid(), threadId: z.uuid() });

export interface ICrmWorkspaceConversation {
  title: string;
  canSend: boolean;
  messages: IChatMessage[];
  actions: IChatAction[];
  participants: ISocialProfile[];
  order: IOrderWorkView | null;
}

export const crmWorkspaceThreadMessageSchema = z.object({
  text: z.string().trim().max(8000),
  operationKey: z.uuid(),
});

export const CRM_WORKSPACE_STAFF_MESSAGE_PREFIX = "workspace-staff:";

const workspaceStaffMessageId = z.tuple([
  z.uuid(),
  z.uuid(),
  z.union([z.uuid(), z.string().regex(/^[a-f0-9]{64}$/)]),
]);

export function taskChatStaffAuthor(message?: {
  metadata?: Record<string, unknown> | null;
  sourceSystemId?: string | null;
}) {
  const recorded = z
    .uuid()
    .safeParse(message?.metadata?.customerWorkStaffSubjectId);
  if (recorded.success) return recorded.data;
  return crmWorkspaceStaffMessageAuthor(message?.sourceSystemId);
}

export function crmWorkspaceStaffMessageAuthor(sourceSystemId?: string | null) {
  if (!sourceSystemId?.startsWith(CRM_WORKSPACE_STAFF_MESSAGE_PREFIX)) {
    return undefined;
  }
  const ids = sourceSystemId.slice(CRM_WORKSPACE_STAFF_MESSAGE_PREFIX.length);
  const parsed = workspaceStaffMessageId.safeParse(ids.split(":"));
  return parsed.success ? parsed.data[1] : undefined;
}

type TJsonDates<T> = {
  [Key in keyof T]: T[Key] extends Date | null
    ? Exclude<T[Key], Date> | string
    : T[Key];
};
export interface ICrmWorkspaceFunnel extends TJsonDates<IFunnel> {}
export interface ICrmWorkspaceFunnelPage extends IPage<ICrmWorkspaceFunnel> {
  total: number;
  nextOffset?: number;
}
export interface ICrmWorkspaceEvent extends TJsonDates<
  Omit<ITaskEvent, "detail">
> {
  detail: Omit<ITaskEvent["detail"], "publicationId">;
}
export interface ICrmWorkspaceTask extends TJsonDates<
  Omit<ITask, "publicationId">
> {
  label: string;
  customerName: string;
  assigneeName?: string;
  assigneeProfile?: Pick<IProfilePresentation, "id" | "title" | "avatar">;
  stageName?: string;
}
export interface ICrmWorkspaceTaskDetail {
  task: ICrmWorkspaceTask;
  funnel: ICrmWorkspaceFunnel;
  stageStates?: Record<string, TTaskStageState>;
  visitedStageIds?: string[];
  awaitingManager?: boolean;
  history: IPage<ICrmWorkspaceEvent>;
  order?: {
    id: string;
    status: string;
    paymentStatus: string | null;
    originalDelivered?: boolean;
    workState?: TWorkFulfillmentState;
    fulfillment?: {
      state: TWorkFulfillmentState;
      trackingNumber?: string;
      canFulfill: boolean;
    };
  };
  canManageTasks: boolean;
  assignmentCandidates?: IStoreParticipant[];
  thread?: {
    id: string;
    title: string;
    chatId: string;
    canSend: boolean;
    actorProfileId?: string;
  };
  costs?: Array<{
    id: string;
    status: string;
    amount: string;
    title: string;
    transfer?: string;
  }>;
}

export interface ICrmWorkspaceFunnelQuery extends z.input<
  typeof crmWorkspaceFunnelListSchema
> {}

export interface ICrmWorkspaceFunnelBySlugQuery extends z.input<
  typeof crmWorkspaceFunnelBySlugSchema
> {}
export interface ICrmWorkspaceTaskQuery extends z.input<
  typeof crmWorkspaceTaskListSchema
> {}
export interface ICrmWorkspaceTaskDetailQuery extends z.input<
  typeof crmWorkspaceTaskDetailSchema
> {}

export interface ICrmWorkspaceThreadQuery extends z.input<
  typeof crmWorkspaceThreadSchema
> {}

export interface ICrmWorkspaceThreadMessage extends z.input<
  typeof crmWorkspaceThreadMessageSchema
> {
  files?: File[];
}
