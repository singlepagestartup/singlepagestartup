import { z } from "zod";
import { assignTaskSchema, transitionTaskSchema } from "./crm-task";
import {
  crmWorkspaceThreadSchema,
  type ICrmWorkspaceTask,
} from "./crm-workspace";

export const storeJoinTaskChatSchema = crmWorkspaceThreadSchema.pick({
  storeId: true,
  taskId: true,
});

export interface IStoreJoinTaskChatInput extends z.input<
  typeof storeJoinTaskChatSchema
> {}

export interface IStoreJoinTaskChatResult {
  kind: "join-task-chat";
  data: { id: string; chatId: string; threadId: string };
}

export const storeTransitionSchema = transitionTaskSchema
  .omit({ actorId: true, actorKind: true, evidence: true, causeId: true })
  .extend({
    reason: z.string().trim().min(1).max(2000),
    evidence: z.string().trim().max(1900).optional(),
  });

export interface IStoreTransitionInput extends z.input<
  typeof storeTransitionSchema
> {}

export interface IStoreTransitionResult {
  kind: "transition";
  data: ICrmWorkspaceTask;
}

export const storeAssignSchema = assignTaskSchema.omit({
  actorId: true,
  assigneeKind: true,
});

export interface IStoreAssignInput extends z.input<typeof storeAssignSchema> {}

export interface IStoreAssignResult {
  kind: "assign";
  data: ICrmWorkspaceTask;
}
