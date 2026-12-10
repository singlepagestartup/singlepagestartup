import type { TEvidenceKind } from "@sps/crm/models/funnel/sdk/model";

export type TTaskStageState =
  "pending" | "required" | "current" | "completed" | "closed";

export type TTaskEventKind =
  | "stage-state"
  | "opened"
  | "assigned"
  | "assignment-released"
  | "transitioned"
  | "evidence-recorded"
  | "customer-message"
  | "staff-message"
  | "stage-entry"
  | "stage-check"
  | "customer-work-resumed"
  | "customer-handoff-requested"
  | "customer-transferred"
  | "customer-cart-approved"
  | "migrated"
  | "offer-attached"
  | "order-attached"
  | "closed"
  | "reminder-due"
  | "deadline-reached";

export interface ITaskEventDetail {
  previousStageId?: string;
  stageId?: string;
  publicationId?: string;
  assignmentRevision?: number;
  assignmentMode?: "stage";
  actionId?: string;
  formId?: string;
  workRequestEventId?: string;
  workReplyCompleted?: true;
  preparationFailures?: number;
  reason?: string;
  timerNumber?: number;
  waitingRevision?: number;
  evidence?: { kind: TEvidenceKind };
}

export interface ITaskEventReferenceInput {
  taskId: string;
  kind: TTaskEventKind;
  causeId?: string | null;
  causeType?: "task-event" | "request";
  evidenceReference?: string;
  detail: ITaskEventDetail;
}

export interface ITaskEventReferenceValues {
  causeId?: string | null;
  detail?: ITaskEventDetail;
}
