import type {
  TTaskEventKind,
  ITaskEventDetail as IStageDetail,
  IModel as IStageEvent,
} from "@sps/crm/relations/tasks-to-stages/sdk/model";
export type {
  TTaskEventKind,
  TTaskStageState,
} from "@sps/crm/relations/tasks-to-stages/sdk/model";
import { z } from "zod";

const reasonSchema = z.string().trim().min(1).max(4000);
const referenceSchema = z.string().trim().min(1).max(180);
export const taskEvidenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("manual"), reason: reasonSchema }),
  z.object({ kind: z.literal("message"), messageId: referenceSchema }),
  z.strictObject({
    kind: z.literal("model-result"),
    fileId: z.uuid().optional(),
  }),
  z.object({
    kind: z.literal("external-event"),
    referenceId: referenceSchema,
  }),
  z.object({
    kind: z.literal("delivery"),
    orderId: z.uuid(),
    deliveryId: referenceSchema,
    stage: z.enum(["preparing", "in-transit", "delivered"]).optional(),
  }),
  z.object({
    kind: z.literal("order-created"),
    orderTaskId: z.uuid(),
    orderId: z.uuid(),
  }),
  z.object({
    kind: z.literal("file-access"),
    orderId: z.uuid(),
    grantId: referenceSchema,
  }),
]);

export type TTaskEvidence = z.infer<typeof taskEvidenceSchema>;

export interface ITaskEventDetail extends IStageDetail {
  productId?: string;
  offerId?: string;
  orderId?: string;
  messageId?: string;
  replyActionId?: string;
  cartSelection?: {
    proposalId: string;
    offerId: string;
    currencyId: string;
    quantity: number;
    amount: string;
    quoteVersion: string;
  };
  evidence?:
    | Exclude<TTaskEvidence, { kind: "order-created" }>
    | { kind: "order-created" }
    | { kind: "message" };
}

type TPartialEvidence<T> = T extends { kind: infer K }
  ? { kind: K } & Partial<T>
  : never;

export interface ITaskEventReferenceDetail extends Omit<
  ITaskEventDetail,
  "cartSelection" | "evidence"
> {
  cartSelection?: Partial<NonNullable<ITaskEventDetail["cartSelection"]>>;
  evidence?: TPartialEvidence<NonNullable<ITaskEventDetail["evidence"]>>;
}

export interface ITaskEventReferenceInput {
  taskId: string;
  kind: TTaskEventKind;
  causeId?: string | null;
  causeType?: "task-event" | "request";
  evidenceReference?: string;
  detail: ITaskEventReferenceDetail;
}

export interface ITaskEventReferenceValues {
  causeId?: string | null;
  detail?: ITaskEventReferenceDetail;
}

export interface ITaskEventReferenceStore {
  prepare(input: ITaskEventReferenceInput): {
    data: ITaskEventReferenceInput;
    attach?(eventId: string): Promise<void>;
  };
  read(eventIds: string[]): Promise<Map<string, ITaskEventReferenceValues>>;
  replyAction?(eventId: string): Promise<string | undefined>;
  attachReplyAction?(eventId: string, actionId: string): Promise<void>;
}

/** Result of scoped history reads, with external transport references resolved. */
export interface ITaskHistoryEvent extends Omit<IStageEvent, "externalCause"> {
  causeId: string | null;
  detail: ITaskEventDetail;
}
