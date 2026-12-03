import type { TTaskEvidence } from "@sps/crm/models/task/sdk/model";
import type { TCoverAttachmentRole } from "@sps/crm/models/funnel/sdk/model";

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
  | "customer-service-selected"
  | "staff-message"
  | "stage-entry"
  | "stage-check"
  | "customer-work-resumed"
  | "customer-handoff-requested"
  | "customer-transferred"
  | "customer-budget-approved"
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
  assigneeId?: string;
  assignmentRevision?: number;
  assignmentMode?: "stage";
  actionId?: string;
  productId?: string;
  offerId?: string;
  orderId?: string;
  formId?: string;
  messageId?: string;
  workRequestEventId?: string;
  workReplyCompleted?: true;
  preparationFailures?: number;
  replyActionId?: string;
  coverAttachmentRole?: TCoverAttachmentRole;
  sourceRevision?: number;
  customerId?: string;
  previousCustomerId?: string;
  approvedMaximum?: string;
  budgetCurrencyId?: string;
  budgetWallets?: {
    payerWalletId: string;
    recipientWalletId: string;
    recipientSubjectId: string;
    revenueAssignmentId: string;
    bankStoreId: string;
  };
  budgetPriceKey?: string;
  budgetRates?: Record<string, string | number>[];
  cartSelection?: {
    proposalId: string;
    offerId: string;
    currencyId: string;
    quantity: number;
    amount: string;
    quoteVersion: string;
  };
  reason?: string;
  timerNumber?: number;
  waitingRevision?: number;
  evidence?:
    | TTaskEvidence
    | { kind: "order-created"; orderId: string; orderTaskId?: undefined };
}

type TPartialEvidence<T> = T extends { kind: infer K }
  ? { kind: K } & Partial<T>
  : never;

export interface ITaskEventReferenceDetail extends Omit<
  ITaskEventDetail,
  "cartSelection" | "evidence"
> {
  cartSelection?: Partial<NonNullable<ITaskEventDetail["cartSelection"]>>;
  evidence?: TPartialEvidence<TTaskEvidence>;
}

export interface ITaskEventReferenceInput {
  taskId: string;
  kind: TTaskEventKind;
  actorId?: string | null;
  causeId?: string | null;
  causeType?: "task-event" | "request";
  evidenceReference?: string;
  detail: ITaskEventReferenceDetail;
}

export interface ITaskEventReferenceValues {
  actorId?: string | null;
  causeId?: string | null;
  detail?: ITaskEventReferenceDetail;
}

export interface ITaskEventReferenceStore {
  prepare(input: ITaskEventReferenceInput): {
    data: ITaskEventReferenceInput;
    attach?(eventId: string): Promise<void>;
  };
  read(eventIds: string[]): Promise<Map<string, ITaskEventReferenceValues>>;
  eventsForActor?(actorId: string): Promise<string[]>;
  eventsForMessages?(messageIds: string[]): Promise<string[]>;
  replyAction?(eventId: string): Promise<string | undefined>;
  attachReplyAction?(eventId: string, actionId: string): Promise<void>;
}
