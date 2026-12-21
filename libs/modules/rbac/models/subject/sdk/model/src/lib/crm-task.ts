import { z } from "zod";
import {
  actorKindSchema,
  pageInputSchema,
  stageIdSchema,
} from "@sps/crm/models/funnel/sdk/model";

import { taskEvidenceSchema } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
export type { TTaskEvidence } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
export * from "@sps/crm/models/task/sdk/model";

const scopeSchema = z.object({ storeId: z.uuid() });
export const taskScopeSchema = scopeSchema.extend({ taskId: z.uuid() });
const auditSchema = z.object({
  actorId: z.uuid(),
  operationKey: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .refine((key) => !key.startsWith("timer:")),
  causeId: z.string().trim().min(1).max(180).optional(),
  causeType: z.enum(["task-event", "request"]).optional(),
  evidenceReference: z.enum(["order-file", "message"]).optional(),
});
const changeSchema = taskScopeSchema.extend({
  ...auditSchema.shape,
  expectedRevision: z.number().int().positive(),
});
const reasonSchema = z.string().trim().min(1).max(4000);

export const openTaskSchema = scopeSchema.extend({
  ...auditSchema.shape,
  funnelId: z.uuid(),
  expectedFunnelRevision: z.number().int().positive().optional(),
  customerId: z.uuid(),
  productId: z.uuid().optional(),
  offerId: z.uuid().optional(),
  orderId: z.uuid().optional(),
  formId: z.uuid().optional(),
});

export const listTasksSchema = scopeSchema.extend({
  ...pageInputSchema.shape,
  funnelId: z.uuid().optional(),
  stageId: stageIdSchema.optional(),
  customerId: z.uuid().optional(),
  overdue: z.boolean().optional(),
  current: z.boolean().optional(),
  orderId: z.uuid().optional(),
  assigneeId: z.uuid().optional(),
  status: z.enum(["active", "waiting", "closed"]).optional(),
  search: z.string().trim().min(1).max(180).optional(),
});

export const taskHistorySchema = taskScopeSchema.extend(pageInputSchema.shape);

export const assignTaskSchema = changeSchema.extend({
  assigneeId: z.uuid(),
  assigneeKind: z.enum(["human", "ai"]),
  assignmentExpiresAt: z.iso.datetime({ offset: true }).optional(),
});

export const resumeCustomerWorkSchema = changeSchema.extend({
  actorKind: z.enum(["manager", "ai"]).optional(),
  assigneeId: z.uuid(),
  expectedAssignmentRevision: z.number().int().positive(),
});

export const transitionTaskSchema = changeSchema.extend({
  actorKind: actorKindSchema,
  expectedAssignmentRevision: z.number().int().nonnegative().optional(),
  actionId: stageIdSchema,
  evidence: taskEvidenceSchema,
});

export const applyTaskStageDecisionSchema = taskScopeSchema.extend({
  stageId: stageIdSchema,
  expectedRevision: z.number().int().positive(),
  assigneeId: z.uuid().nullable(),
  expectedAssignmentRevision: z.number().int().nonnegative(),
  destinationStageId: stageIdSchema.optional(),
  decision: z.enum(["advance", "reject", "deadline"]),
});

export const recordTaskEvidenceSchema = transitionTaskSchema.omit({
  actionId: true,
});
export const customerTaskActivitySchema = z.discriminatedUnion("kind", [
  changeSchema.extend({ kind: z.literal("customer-handoff-requested") }),
  changeSchema.extend({
    kind: z.literal("customer-cart-approved"),
    orderId: z.uuid(),
    cartSelection: z
      .object({
        proposalId: z.uuid(),
        offerId: z.uuid(),
        currencyId: z.uuid(),
        quantity: z.number().int().positive(),
        amount: z.string().trim().min(1).max(50),
        quoteVersion: z.string().trim().min(1).max(180),
      })
      .strict(),
  }),
]);
export const transferTaskCustomerSchema = changeSchema.extend({
  previousCustomerId: z.uuid(),
  customerId: z.uuid(),
});
export const getTaskWorkSchema = taskScopeSchema.extend({
  messageId: z.uuid().optional(),
  acceptedMessageId: z.uuid().optional(),
  acceptedEventId: z.uuid().optional(),
  eventId: z.uuid().optional(),
  assigneeId: z.uuid(),
  expectedRevision: z.number().int().positive().optional(),
  expectedAssignmentRevision: z.number().int().nonnegative(),
});

export const attachTaskFunnelSchema = taskScopeSchema.extend({
  funnelId: z.uuid(),
});
export interface IAttachTaskFunnel extends z.infer<
  typeof attachTaskFunnelSchema
> {}

export const attachTaskOfferSchema = changeSchema.extend({ offerId: z.uuid() });
export interface IAttachTaskOffer extends z.infer<
  typeof attachTaskOfferSchema
> {}

export const attachTaskOrderSchema = changeSchema.extend({ orderId: z.uuid() });
export const closeTaskSchema = changeSchema.extend({ reason: reasonSchema });

export const applyTimerSchema = taskScopeSchema.extend({
  timerKey: z.string().trim().min(1).max(180),
});
export const listDueTasksSchema = scopeSchema.extend({
  limit: z.number().int().min(1).max(100).optional(),
});

export interface IOpenTask extends z.infer<typeof openTaskSchema> {}
export interface ITaskScope extends z.infer<typeof taskScopeSchema> {}
export interface IListTasks extends z.infer<typeof listTasksSchema> {}
export interface ITaskHistory extends z.infer<typeof taskHistorySchema> {}
export interface IAssignTask extends z.infer<typeof assignTaskSchema> {}
export interface IResumeCustomerWork extends z.infer<
  typeof resumeCustomerWorkSchema
> {}
export interface ITransitionTask extends z.infer<typeof transitionTaskSchema> {}
export interface IApplyTaskStageDecision extends z.infer<
  typeof applyTaskStageDecisionSchema
> {}
export interface IRecordTaskEvidence extends z.infer<
  typeof recordTaskEvidenceSchema
> {}
export type TCustomerTaskActivity = z.infer<typeof customerTaskActivitySchema>;
export interface ITransferTaskCustomer extends z.infer<
  typeof transferTaskCustomerSchema
> {}
export interface IGetTaskWork extends z.infer<typeof getTaskWorkSchema> {}
export interface IAttachTaskOrder extends z.infer<
  typeof attachTaskOrderSchema
> {}
export interface ICloseTask extends z.infer<typeof closeTaskSchema> {}
export interface IApplyTimer extends z.infer<typeof applyTimerSchema> {}
export interface IListDueTasks extends z.infer<typeof listDueTasksSchema> {}

import type { IModel as ICrmTask } from "@sps/crm/models/task/sdk/model";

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

/** Result of the Subject's scoped task workflow operations. */
export interface ITaskWorkflow extends ICrmTask {
  customerId: string;
  assigneeId: string | null;
  assignedAgentId: string | null;
  funnelId: string;
  publicationId: string;
  storeId: string;
  productId: string | null;
  offerId: string | null;
  orderId: string | null;
  offerIds: string[];
  orderIds: string[];
}
