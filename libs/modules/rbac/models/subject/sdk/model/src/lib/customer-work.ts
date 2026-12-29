import type { IModel as IEcommerceModuleProduct } from "@sps/ecommerce/models/product/sdk/model";
import type { ITaskWorkflow as ICrmTask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IModel as ISocialModuleThread } from "@sps/social/models/thread/sdk/model";
import { z } from "zod";
import {
  attachedProductReferenceSchema,
  type IAttachedProduct,
} from "./attached-product";
import { ecommerceOrderCreateSchema } from "./ecommerce-product-purchase";
import type { TStageWorkCapability } from "@sps/crm/models/funnel/sdk/model";
import type { IProviderTerms, IProviderType } from "./provider-connections";
import { ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS } from "@sps/shared-utils";

export const customerWorkCartSelectionSchema = z
  .object({
    offerId: z.uuid(),
    currencyId: z.uuid(),
    quantity: z
      .number()
      .int()
      .min(ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS.min)
      .max(ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS.max),
  })
  .strict();

const scopeSchema = z.object({
  storeId: z.uuid(),
  operationKey: z.uuid(),
});
const offerScopeSchema = scopeSchema.extend({
  productId: z.uuid(),
  offerId: z.uuid(),
});

export const customerWorkScopeSchema = z.object({
  storeId: z.uuid(),
  taskId: z.uuid(),
});
export const customerWorkOfferScopeSchema = z.object({
  storeId: z.uuid(),
  offerId: z.uuid(),
  productId: z.uuid(),
});
export const customerOrderDiscussionScopeSchema = z.object({
  storeId: z.uuid(),
  orderId: z.uuid(),
});
export const customerWorkInputs = {
  askCustomerWork: offerScopeSchema.strict(),
  addCustomerWork: offerScopeSchema
    .extend({
      consultationTaskId: z.uuid().optional(),
      selection: ecommerceOrderCreateSchema
        .omit({
          productId: true,
          storeId: true,
          offerId: true,
        })
        .strict(),
    })
    .strict(),
  openCustomerCartDiscussion: offerScopeSchema
    .extend({
      orderId: z.uuid(),
    })
    .strict(),
  enterCustomerOrderDiscussion: scopeSchema
    .extend({
      orderId: z.uuid(),
      taskId: z.uuid(),
    })
    .strict(),
  beginCustomerCheckout: scopeSchema.extend({ taskId: z.uuid() }).strict(),
  answerCustomerCheckout: scopeSchema
    .extend({
      taskId: z.uuid(),
      messageId: z.uuid(),
      value: z.string().min(1).max(64),
    })
    .strict(),
  confirmCustomerCart: scopeSchema
    .extend({
      taskId: z.uuid(),
      proposalId: z.uuid(),
    })
    .strict(),
  sendCustomerWorkMessage: scopeSchema
    .extend({
      attachedProduct: attachedProductReferenceSchema.optional(),
      taskId: z.uuid(),
      text: z.string().trim().min(1).max(8000),
    })
    .strict(),
  requestCustomerHandoff: scopeSchema
    .extend({
      taskId: z.uuid(),
    })
    .strict(),
  approveCustomerBudget: scopeSchema
    .extend({
      walletId: z.uuid().optional(),
      taskId: z.uuid(),
      messageId: z.uuid().optional(),
      maximum: z
        .string()
        .regex(/^(?:0|[1-9][0-9]{0,25})(?:\.[0-9]{1,18})?$/)
        .refine((value) => /[1-9]/.test(value))
        .optional(),
      priceKey: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .strict(),
  rememberCustomerWork: scopeSchema
    .extend({
      taskId: z.uuid(),
      text: z.string().trim().min(1).max(2000),
    })
    .strict(),
  forgetCustomerWork: scopeSchema
    .extend({
      taskId: z.uuid(),
      sourceId: z.uuid(),
    })
    .strict(),
  updateCustomerWorkNote: scopeSchema
    .extend({
      taskId: z.uuid(),
      sourceId: z.uuid(),
      text: z.string().trim().min(1).max(2000),
    })
    .strict(),
} as const;
export interface ICustomerWorkInputs {
  askCustomerWork: z.input<typeof customerWorkInputs.askCustomerWork>;
  addCustomerWork: z.input<typeof customerWorkInputs.addCustomerWork>;
  openCustomerCartDiscussion: z.input<
    typeof customerWorkInputs.openCustomerCartDiscussion
  >;
  enterCustomerOrderDiscussion: z.input<
    typeof customerWorkInputs.enterCustomerOrderDiscussion
  >;
  beginCustomerCheckout: z.input<
    typeof customerWorkInputs.beginCustomerCheckout
  >;
  answerCustomerCheckout: z.input<
    typeof customerWorkInputs.answerCustomerCheckout
  >;
  confirmCustomerCart: z.input<typeof customerWorkInputs.confirmCustomerCart>;
  sendCustomerWorkMessage: z.input<
    typeof customerWorkInputs.sendCustomerWorkMessage
  >;
  requestCustomerHandoff: z.input<
    typeof customerWorkInputs.requestCustomerHandoff
  >;
  approveCustomerBudget: z.input<
    typeof customerWorkInputs.approveCustomerBudget
  >;
  rememberCustomerWork: z.input<typeof customerWorkInputs.rememberCustomerWork>;
  forgetCustomerWork: z.input<typeof customerWorkInputs.forgetCustomerWork>;
  updateCustomerWorkNote: z.input<
    typeof customerWorkInputs.updateCustomerWorkNote
  >;
}

export const customerWorkPaths = {
  customerWorkAvailability: (input: ICustomerWorkOfferScope) =>
    `products/${encodeURIComponent(input.productId)}/offers/${encodeURIComponent(input.offerId)}/availability`,
  customerWorkForOrder: (
    input: z.input<typeof customerOrderDiscussionScopeSchema>,
  ) => `orders/${encodeURIComponent(input.orderId)}/discussion`,
  customerWork: (input: ICustomerWorkScope) =>
    `tasks/${encodeURIComponent(input.taskId)}`,
  askCustomerWork: (input: ICustomerWorkInputs["askCustomerWork"]) =>
    `products/${encodeURIComponent(input.productId)}/offers/${encodeURIComponent(input.offerId)}/questions`,
  addCustomerWork: (input: ICustomerWorkInputs["addCustomerWork"]) =>
    `products/${encodeURIComponent(input.productId)}/offers/${encodeURIComponent(input.offerId)}/cart`,
  openCustomerCartDiscussion: (
    input: ICustomerWorkInputs["openCustomerCartDiscussion"],
  ) =>
    `orders/${encodeURIComponent(input.orderId)}/products/${encodeURIComponent(input.productId)}/offers/${encodeURIComponent(input.offerId)}/discussion`,
  enterCustomerOrderDiscussion: (
    input: ICustomerWorkInputs["enterCustomerOrderDiscussion"],
  ) =>
    `orders/${encodeURIComponent(input.orderId)}/tasks/${encodeURIComponent(input.taskId)}/discussion`,
  beginCustomerCheckout: (
    input: ICustomerWorkInputs["beginCustomerCheckout"],
  ) => `tasks/${encodeURIComponent(input.taskId)}/checkout`,
  answerCustomerCheckout: (
    input: ICustomerWorkInputs["answerCustomerCheckout"],
  ) =>
    `tasks/${encodeURIComponent(input.taskId)}/messages/${encodeURIComponent(input.messageId)}/checkout`,
  confirmCustomerCart: (input: ICustomerWorkInputs["confirmCustomerCart"]) =>
    `tasks/${encodeURIComponent(input.taskId)}/proposals/${encodeURIComponent(input.proposalId)}/confirmation`,
  sendCustomerWorkMessage: (
    input: ICustomerWorkInputs["sendCustomerWorkMessage"],
  ) => `tasks/${encodeURIComponent(input.taskId)}/messages`,
  requestCustomerHandoff: (
    input: ICustomerWorkInputs["requestCustomerHandoff"],
  ) => `tasks/${encodeURIComponent(input.taskId)}/handoff`,
  approveCustomerBudget: (
    input: ICustomerWorkInputs["approveCustomerBudget"],
  ) => `tasks/${encodeURIComponent(input.taskId)}/budget-approvals`,
  rememberCustomerWork: (input: ICustomerWorkInputs["rememberCustomerWork"]) =>
    `tasks/${encodeURIComponent(input.taskId)}/notes`,
  forgetCustomerWork: (input: ICustomerWorkInputs["forgetCustomerWork"]) =>
    `tasks/${encodeURIComponent(input.taskId)}/notes/${encodeURIComponent(input.sourceId)}`,
  updateCustomerWorkNote: (
    input: ICustomerWorkInputs["updateCustomerWorkNote"],
  ) =>
    `tasks/${encodeURIComponent(input.taskId)}/notes/${encodeURIComponent(input.sourceId)}`,
};

export type TCustomerWorkCommand =
  | (ICustomerWorkInputs["askCustomerWork"] & { operation: "ask" })
  | (ICustomerWorkInputs["addCustomerWork"] & { operation: "add" })
  | (ICustomerWorkInputs["openCustomerCartDiscussion"] & {
      operation: "open-cart-discussion";
    })
  | (ICustomerWorkInputs["enterCustomerOrderDiscussion"] & {
      operation: "enter-order-discussion";
    })
  | (ICustomerWorkInputs["beginCustomerCheckout"] & {
      operation: "chat-checkout";
      input:
        | { kind: "begin" }
        | { kind: "button"; messageId: string; value: string };
    })
  | (ICustomerWorkInputs["confirmCustomerCart"] & { operation: "confirm-cart" })
  | (ICustomerWorkInputs["sendCustomerWorkMessage"] & { operation: "message" })
  | (ICustomerWorkInputs["requestCustomerHandoff"] & { operation: "handoff" })
  | (ICustomerWorkInputs["approveCustomerBudget"] & {
      operation: "approve-budget";
    })
  | (ICustomerWorkInputs["rememberCustomerWork"] & {
      operation: "remember";
      sourceId?: string;
    })
  | (ICustomerWorkInputs["forgetCustomerWork"] & { operation: "forget" });
export interface ICustomerWorkScope extends z.infer<
  typeof customerWorkScopeSchema
> {}
export interface ICustomerWorkOfferScope extends z.infer<
  typeof customerWorkOfferScopeSchema
> {}
export interface ICustomerWorkOfferAvailability {
  consultation: boolean;
  order: boolean;
  workPaymentMode?: "metered" | "fixed-result";
  workMetered?: boolean;
  ongoingChat?: true;
  workFundingRequired?: boolean;
  workAgentUnavailable?: boolean;
  workTariff?: ICustomerWorkTariff;
}

export interface ICustomerWorkModelRate {
  capability: TStageWorkCapability;
  model: string;
  input: string;
  cachedInput?: string;
  cacheWrite?: string;
  output?: string;
}

export interface ICustomerWorkTariff {
  reserveUsd?: string;
  /** Wallet currency in which the per-model-token rates are charged. */
  currency?: { slug: string; symbol: string };
  rates: ICustomerWorkModelRate[];
}

export interface ICustomerWorkMessage {
  id: string;
  author: string;
  kind: "customer" | "operator";
  body: string;
  attachedProduct?: IAttachedProduct;
}

export interface ICustomerWorkMemoryNote {
  id: string;
  text: string;
}

export interface ICustomerWorkMemory {
  notes: ICustomerWorkMemoryNote[];
}

export interface ICustomerWorkRate extends IProviderTerms {
  capability: TStageWorkCapability;
  provider: IProviderType;
  model: string;
}

export interface ICustomerWorkPrice {
  key: string;
  rates: ICustomerWorkRate[];
}

const customerWorkRateCallbackPrefix = "work-rate:";
const customerWorkRatePromptSchema = z.object({
  taskId: z.uuid(),
  priceKey: z.string().regex(/^[a-f0-9]{64}$/),
  maximum: z.string().optional(),
});

export function customerWorkRateCallback(messageId: string) {
  return `${customerWorkRateCallbackPrefix}${messageId}`;
}

export function isCustomerWorkRateCallback(value: string) {
  return value.startsWith(customerWorkRateCallbackPrefix);
}

export function customerWorkFundingDelayNoticeKey(eventId: string) {
  return `work-funding-delay:${eventId}`;
}

export function customerWorkReplyFailureNoticeKey(eventId: string) {
  return `work-reply-failure:${eventId}`;
}

export function customerWorkRatePromptKey(
  taskId: string,
  assignmentRevision: number,
  priceKey: string,
) {
  return `customer-work-rate:${taskId}:${assignmentRevision}:${priceKey}`;
}

export function readCustomerWorkRatePrompt(message: {
  id: string;
  variant: string;
  workReplyKey?: string | null;
  metadata?: Record<string, unknown> | null;
  interaction?: unknown;
}) {
  if (message.variant !== "customer-work") return;
  const prompt = customerWorkRatePromptSchema.safeParse(
    message.metadata?.customerWorkRatePrompt,
  ).data;
  if (
    !prompt ||
    !message.workReplyKey?.startsWith(`customer-work-rate:${prompt.taskId}:`)
  )
    return;
  if (z.strictObject({}).nullish().safeParse(message.interaction).success) {
    return prompt;
  }
  const keyboard = z
    .object({
      inline_keyboard: z.tuple([
        z.tuple([
          z.object({ text: z.string().min(1), callback_data: z.string() }),
        ]),
      ]),
    })
    .safeParse(message.interaction).data;
  const button = keyboard?.inline_keyboard[0][0];
  if (button?.callback_data !== customerWorkRateCallback(message.id)) return;
  return prompt;
}

export interface ICustomerWorkCartSelection extends z.infer<
  typeof customerWorkCartSelectionSchema
> {}

export interface ICustomerWorkCartOffer {
  offerId: string;
  productId: string;
  title: string;
  prices: { currencyId: string; currency: string; unitAmount: string }[];
}

export interface ICustomerWorkCartProposal extends ICustomerWorkCartSelection {
  id: string;
  title: string;
  currency: string;
  amount: string;
  expiresAt: string;
  orderId?: string;
}

export interface ILinkedChatProduct extends Pick<
  IEcommerceModuleProduct,
  "id" | "slug" | "title"
> {}

export interface ISocialModuleChatThread extends ISocialModuleThread {
  hasCustomerWork?: boolean;
  linkedProducts?: ILinkedChatProduct[];
}

export interface ICustomerWorkOrderSummary {
  product: Pick<
    IEcommerceModuleProduct,
    "id" | "slug" | "title" | "shortDescription" | "type"
  >;
  quantity: number;
  offerId?: string;
  total?: { amount: number; symbol: string; precision: number };
}

export interface ICustomerWorkView {
  checkoutUrl?: string;
  storeId: string;
  taskId: string;
  chatId: string;
  threadId: string;
  orderId?: string;
  meteredOrder?: true;
  orderSummary?: ICustomerWorkOrderSummary;
  offerId?: string;
  productSlug?: string;
  productTitle?: IEcommerceModuleProduct["title"];
  consultationTaskId?: string;
  operator?: string;
  storefrontNavigation?: boolean;
  stageSkills?: { slug: string; title: string }[];
  canRequestManager: boolean;
  awaitingManager?: boolean;
  workflow?: {
    title: string;
    stageId?: string;
    stageTitle: string;
    ongoingChat?: true;
    checkoutPromptId?: string;
    checkoutCurrencyId?: string;
    orderStep?: "ecommerce-module-order-payment" | "order-file-delivery";
  };
  assignment: "assistant" | "manager" | "unassigned";
  status: "active" | "waiting" | "closed";
  discussionOnly?: boolean;
  messageInput?: { attachments: boolean; maxTextLength: number };
  storeTest?: { storeSlug: string; funnelId: string; funnelSlug: string };
  customerPays: boolean;
  requiredMaximum?: string;
  ratePromptMessageId?: string;
  price?: ICustomerWorkPrice;
  approvedMaximum?: string;
  memory?: ICustomerWorkMemory;
  cartProposal?: ICustomerWorkCartProposal;
  messages: ICustomerWorkMessage[];
}

export function isStoreTest(openingKey?: string | null) {
  return openingKey?.startsWith("store-test:") === true;
}

export function canDiscussCompletedOrder(
  task: Pick<ICrmTask, "status" | "outcome" | "orderId">,
) {
  return (
    task.status === "closed" && task.outcome === "completed" && !!task.orderId
  );
}

export interface IPendingCustomerWork {
  storeId: string;
  taskId: string;
  eventId: string;
  /** Persisted Social input. Technical task triggers have only an eventId. */
  messageId?: string;
  assigneeId: string;
  assignmentRevision: number;
  capability: "text";
  purpose?: "stage-check";
  stageEntry?: ICustomerWorkStageEntry;
  stageOutputMessageId?: string;
}

export interface ICustomerWorkStageEntry {
  stageStateId: string;
  stageRevision: number;
  messageId: string;
}

export interface ICustomerWorkRun extends Omit<
  IPendingCustomerWork,
  "capability"
> {}

export interface ICustomerWorkSkillSelectionScope {
  stageId: string;
  publicationId: string | null;
  assigneeId: string;
  assignmentRevision: number;
}

export interface ICustomerWorkSourceVersion {
  id: string;
  version: string;
  orderResultPath?: string;
}

export interface ICustomerWorkRunAttachment {
  messageId: string;
  id: string;
  name: string;
  digest: string;
  mimeType: string;
}

export function customerWorkAttachmentPath(
  subjectId: string,
  threadId: string,
  messageId: string,
  attachmentId: string,
) {
  return `/api/rbac/subjects/${encodeURIComponent(subjectId)}/customer-work/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`;
}

const executionReplyPrefix = "execution:";
const previousExecutionReplyPrefix = "attempt:";

export function executionReplyKeys(id: string) {
  return [
    `${executionReplyPrefix}${id}`,
    `${previousExecutionReplyPrefix}${id}`,
  ] as const;
}

export function executionReplyReference(key?: string | null) {
  const prefix = [executionReplyPrefix, previousExecutionReplyPrefix].find(
    (prefix) => key?.startsWith(prefix),
  );
  return prefix ? key?.slice(prefix.length) : undefined;
}

export interface ICustomerWorkReply extends ICustomerWorkRun {
  orderResultFileId?: string;
  executionId?: string;
  text: string;
  sourceVersions?: ICustomerWorkSourceVersion[];
  cartSelection?: ICustomerWorkCartSelection;
  skillClarification?: true;
  skillSelectionScope?: ICustomerWorkSkillSelectionScope;
}
