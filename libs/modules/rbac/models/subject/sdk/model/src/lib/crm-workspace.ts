import { z } from "zod";
import { customerWorkOfferScopeSchema } from "./customer-work";
import { orderWorkFulfillmentSchema, type IOrderWorkView } from "./order-work";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import type { IChatAction } from "@sps/social/models/action/sdk/model";
import type {
  IModel as ISocialProfile,
  IProfilePresentation,
} from "@sps/social/models/profile/sdk/model";
import type {
  IModel as IEcommerceOrder,
  IStoreOrderRow,
  IOrderPhysicalEvent,
  TWorkFulfillmentState,
} from "@sps/ecommerce/models/order/sdk/model";
import { pageInputSchema, type IPage } from "@sps/crm/models/funnel/sdk/model";
import type { IStoreFunnel as IFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import {
  getFunnelBySlugSchema,
  funnelEditCommands,
  listFunnelsSchema,
  saveFunnelSchema,
} from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import type {
  ITaskHistoryEvent as ITaskEvent,
  TTaskStageState,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import {
  assignTaskSchema,
  listTasksSchema,
  transitionTaskSchema,
  type ITaskWorkflow as ITask,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";

export const crmWorkspaceFunnelListSchema = listFunnelsSchema;
export const crmWorkspaceFunnelBySlugSchema = getFunnelBySlugSchema;
export const crmWorkspaceStoreListSchema = z.object({
  storeSlug: z.string().min(1).optional(),
  tasks: z.boolean().optional(),
});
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

export const crmWorkspaceStorePageSchema = z.object({
  storeId: z.uuid(),
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(180).optional(),
});
export const crmWorkspaceCustomerSchema = z.object({
  storeId: z.uuid(),
  customerId: z.uuid(),
});
export const crmWorkspaceOrdersSchema = crmWorkspaceStorePageSchema.extend({
  customerId: z.uuid().optional(),
});
export interface ICrmWorkspaceCustomerQuery extends z.input<
  typeof crmWorkspaceCustomerSchema
> {}

export interface ICrmWorkspaceCustomer extends Pick<
  ISocialProfile,
  "title" | "subtitle"
> {
  subjectId: string;
  subjectSlug: string;
  profileSlug: string | null;
  orderCount: number;
}

export interface ICrmWorkspaceCustomerPage {
  items: ICrmWorkspaceCustomer[];
  total: number;
}

export const crmWorkspaceEmployeeListSchema = crmWorkspaceStorePageSchema;
export const crmWorkspaceEmployeeDetailSchema = z.object({
  storeId: z.uuid(),
  subjectId: z.uuid(),
});

export interface ICrmWorkspaceStorePageQuery {
  storeId: string;
  offset?: number;
  limit?: number;
  search?: string;
}
export interface ICrmWorkspaceEmployeeListQuery extends ICrmWorkspaceStorePageQuery {}

export interface ICrmWorkspaceStoreOrder extends Pick<
  IEcommerceOrder,
  "id" | "status"
> {
  createdAt: string;
}

export const crmWorkspaceOrderSchema = z.object({
  storeId: z.uuid(),
  orderId: z.uuid(),
});

export interface ICrmWorkspaceOrderQuery extends z.input<
  typeof crmWorkspaceOrderSchema
> {}

export interface ICrmOrderContents {
  resultFiles?: Array<{
    id: string;
    mime?: string;
    name?: string;
    createdAt: string;
    original?: true;
  }>;
  lines: Array<{
    id: string;
    productId: string;
    title: Record<string, string | undefined> | null;
    name: string;
    quantity: number;
    destination: {
      address?: string;
      region?: string;
      pickupPointId?: string;
      coordinates?: { latitude: number; longitude: number };
    };
  }>;
  comment: string | null;
  trackingNumber: string | null;
  payments?: Array<{
    id: string;
    status: string;
    currency: string | null;
    amount: number | null;
    paid: number | null;
    invoices: Array<{ id: string; status: string }>;
  }>;
}

export interface ICrmWorkspaceOrderDetail
  extends ICrmWorkspaceStoreOrder, ICrmOrderContents {
  customers: Array<{
    subjectId: string;
    name: string;
    profile?: Pick<ISocialProfile, "slug" | "title" | "subtitle">;
  }>;
  tasks: Array<Pick<ICrmWorkspaceTask, "id" | "label">>;
}

export interface ICrmWorkspaceOrderPage {
  items: IStoreOrderRow[];
  total: number;
  nextOffset?: number;
}

export interface ICrmWorkspaceEmployeeDetailQuery extends z.input<
  typeof crmWorkspaceEmployeeDetailSchema
> {}

const crmWorkspaceSaveSchema = saveFunnelSchema
  .omit({ bindings: true })
  .strict();
const crmWorkspaceTransitionSchema = transitionTaskSchema
  .omit({ actorId: true, actorKind: true, evidence: true, causeId: true })
  .extend({
    reason: z.string().trim().min(1).max(2000),
    evidence: z.string().trim().max(1900).optional(),
  });

const crmWorkspaceAssignSchema = assignTaskSchema.omit({
  actorId: true,
  assigneeKind: true,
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

const participantIds = z.array(z.uuid()).max(100).optional();

export const crmWorkspaceInputs = {
  createEmployee: z.object({
    storeId: z.uuid(),
    name: z.string().trim().min(1).max(120),
    operationKey: z.uuid(),
  }),
  setEmployeeWorkWallet: crmWorkspaceEmployeeDetailSchema.extend({
    walletId: z.uuid().optional(),
  }),
  openEmployeeChat: crmWorkspaceEmployeeDetailSchema,
  createEmployeeThread: crmWorkspaceEmployeeDetailSchema.extend({
    title: z.string().trim().min(1).max(120),
    operationKey: z.uuid(),
  }),
  joinTaskChat: crmWorkspaceThreadSchema.pick({ storeId: true, taskId: true }),
  openOrderWork: z.object({
    storeId: z.uuid(),
    orderId: z.uuid(),
    participantIds,
  }),
  askOffer: customerWorkOfferScopeSchema.extend({
    operationKey: z.uuid(),
    participantIds,
  }),
  addOffer: customerWorkOfferScopeSchema.extend({
    operationKey: z.uuid(),
    participantIds,
  }),
  fulfill: orderWorkFulfillmentSchema.extend({ orderId: z.uuid() }),
  createFunnel: crmWorkspaceSaveSchema.omit({ funnelId: true }),
  saveFunnelSettings: funnelEditCommands[0].shape.funnel,
  createFunnelStage: funnelEditCommands[1].shape.funnel,
  updateFunnelStage: funnelEditCommands[1].shape.funnel,
  moveFunnelStage: funnelEditCommands[2].shape.funnel,
  deleteFunnelStage: funnelEditCommands[3].shape.funnel,
  transition: crmWorkspaceTransitionSchema,
  assign: crmWorkspaceAssignSchema,
} as const;

export interface ICrmWorkspaceInputs {
  createEmployee: z.input<typeof crmWorkspaceInputs.createEmployee>;
  setEmployeeWorkWallet: z.input<
    typeof crmWorkspaceInputs.setEmployeeWorkWallet
  >;
  openEmployeeChat: z.input<typeof crmWorkspaceInputs.openEmployeeChat>;
  createEmployeeThread: z.input<typeof crmWorkspaceInputs.createEmployeeThread>;
  joinTaskChat: z.input<typeof crmWorkspaceInputs.joinTaskChat>;
  openOrderWork: z.input<typeof crmWorkspaceInputs.openOrderWork>;
  askOffer: z.input<typeof crmWorkspaceInputs.askOffer>;
  addOffer: z.input<typeof crmWorkspaceInputs.addOffer>;
  fulfill: z.input<typeof crmWorkspaceInputs.fulfill>;
  createFunnel: z.input<typeof crmWorkspaceInputs.createFunnel>;
  saveFunnelSettings: z.input<typeof crmWorkspaceInputs.saveFunnelSettings>;
  createFunnelStage: z.input<typeof crmWorkspaceInputs.createFunnelStage>;
  updateFunnelStage: z.input<typeof crmWorkspaceInputs.updateFunnelStage>;
  moveFunnelStage: z.input<typeof crmWorkspaceInputs.moveFunnelStage>;
  deleteFunnelStage: z.input<typeof crmWorkspaceInputs.deleteFunnelStage>;
  transition: z.input<typeof crmWorkspaceInputs.transition>;
  assign: z.input<typeof crmWorkspaceInputs.assign>;
}

export const crmWorkspaceRoutes = {
  createEmployee: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["createEmployee"]) =>
      `stores/${encodeURIComponent(input.storeId)}/employees`,
    body: crmWorkspaceInputs.createEmployee.omit({ storeId: true }).strip()
      .parse,
  },
  setEmployeeWorkWallet: {
    method: "PATCH",
    path: (input: ICrmWorkspaceInputs["setEmployeeWorkWallet"]) =>
      `stores/${encodeURIComponent(input.storeId)}/employees/${encodeURIComponent(input.subjectId)}/work-wallet`,
    body: crmWorkspaceInputs.setEmployeeWorkWallet
      .omit({ storeId: true, subjectId: true })
      .strip().parse,
  },
  openEmployeeChat: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["openEmployeeChat"]) =>
      `stores/${encodeURIComponent(input.storeId)}/employees/${encodeURIComponent(input.subjectId)}/chat`,
    body: crmWorkspaceInputs.openEmployeeChat
      .omit({ storeId: true, subjectId: true })
      .strip().parse,
  },
  createEmployeeThread: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["createEmployeeThread"]) =>
      `stores/${encodeURIComponent(input.storeId)}/employees/${encodeURIComponent(input.subjectId)}/threads`,
    body: crmWorkspaceInputs.createEmployeeThread
      .omit({ storeId: true, subjectId: true })
      .strip().parse,
  },
  joinTaskChat: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["joinTaskChat"]) =>
      `stores/${encodeURIComponent(input.storeId)}/tasks/${encodeURIComponent(input.taskId)}/chat`,
    body: crmWorkspaceInputs.joinTaskChat
      .omit({ storeId: true, taskId: true })
      .strip().parse,
  },
  openOrderWork: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["openOrderWork"]) =>
      `stores/${encodeURIComponent(input.storeId)}/orders/${encodeURIComponent(input.orderId)}/work`,
    body: crmWorkspaceInputs.openOrderWork
      .omit({ storeId: true, orderId: true })
      .strip().parse,
  },
  askOffer: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["askOffer"]) =>
      `stores/${encodeURIComponent(input.storeId)}/offers/${encodeURIComponent(input.offerId)}/questions`,
    body: crmWorkspaceInputs.askOffer
      .omit({ storeId: true, offerId: true })
      .strip().parse,
  },
  addOffer: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["addOffer"]) =>
      `stores/${encodeURIComponent(input.storeId)}/offers/${encodeURIComponent(input.offerId)}/cart`,
    body: crmWorkspaceInputs.addOffer
      .omit({ storeId: true, offerId: true })
      .strip().parse,
  },
  fulfill: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["fulfill"]) =>
      `stores/${encodeURIComponent(input.storeId)}/orders/${encodeURIComponent(input.orderId)}/tasks/${encodeURIComponent(input.taskId)}/fulfillment`,
    body: crmWorkspaceInputs.fulfill
      .omit({ storeId: true, orderId: true, taskId: true })
      .strip().parse,
  },
  createFunnel: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["createFunnel"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels`,
    body: crmWorkspaceInputs.createFunnel.omit({ storeId: true }).strip().parse,
  },
  saveFunnelSettings: {
    method: "PATCH",
    path: (input: ICrmWorkspaceInputs["saveFunnelSettings"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels/${encodeURIComponent(input.funnelId)}/settings`,
    body: crmWorkspaceInputs.saveFunnelSettings
      .omit({ storeId: true, funnelId: true })
      .strip().parse,
  },
  createFunnelStage: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["createFunnelStage"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels/${encodeURIComponent(input.funnelId)}/stages`,
    body: crmWorkspaceInputs.createFunnelStage
      .omit({ storeId: true, funnelId: true })
      .strip().parse,
  },
  updateFunnelStage: {
    method: "PATCH",
    path: (input: ICrmWorkspaceInputs["updateFunnelStage"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels/${encodeURIComponent(input.funnelId)}/stages/${encodeURIComponent(input.stage.id)}`,
    body: crmWorkspaceInputs.updateFunnelStage
      .omit({ storeId: true, funnelId: true })
      .strip().parse,
  },
  moveFunnelStage: {
    method: "PATCH",
    path: (input: ICrmWorkspaceInputs["moveFunnelStage"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels/${encodeURIComponent(input.funnelId)}/stages/${encodeURIComponent(input.stageId)}/position`,
    body: crmWorkspaceInputs.moveFunnelStage
      .omit({ storeId: true, funnelId: true, stageId: true })
      .strip().parse,
  },
  deleteFunnelStage: {
    method: "DELETE",
    path: (input: ICrmWorkspaceInputs["deleteFunnelStage"]) =>
      `stores/${encodeURIComponent(input.storeId)}/funnels/${encodeURIComponent(input.funnelId)}/stages/${encodeURIComponent(input.stageId)}`,
    query: crmWorkspaceInputs.deleteFunnelStage
      .omit({ storeId: true, funnelId: true, stageId: true })
      .strip().parse,
  },
  transition: {
    method: "POST",
    path: (input: ICrmWorkspaceInputs["transition"]) =>
      `stores/${encodeURIComponent(input.storeId)}/tasks/${encodeURIComponent(input.taskId)}/transitions`,
    body: crmWorkspaceInputs.transition
      .omit({ storeId: true, taskId: true })
      .strip().parse,
  },
  assign: {
    method: "PATCH",
    path: (input: ICrmWorkspaceInputs["assign"]) =>
      `stores/${encodeURIComponent(input.storeId)}/tasks/${encodeURIComponent(input.taskId)}/assignee`,
    body: crmWorkspaceInputs.assign
      .omit({ storeId: true, taskId: true })
      .strip().parse,
  },
} as const;

export interface ICrmWorkspaceStore {
  id: string;
  title: string;
  slug: string;
  variants: string[];
}
export interface ICrmWorkspaceStoreListItem extends ICrmWorkspaceStore {
  productCount: number;
  employeeCount: number;
}
export interface ICrmWorkspaceOverview {
  productCount: number;
  orderCount: number;
  taskCount: number;
}
export interface ICrmWorkspaceOffer {
  id: string;
  productId: string;
  title: string;
  kind: "service" | "physical";
  workPaymentMode?: "metered" | "fixed-result";
}
export interface ICrmWorkspaceProduct {
  id: string;
  title?: string;
  localizedTitle?: Record<string, string | undefined>;
}
export interface ICrmWorkspaceParticipant {
  id: string;
  name: string;
  kind: "human" | "ai";
  profileId?: string;
}
export interface ICrmWorkspaceEmployee {
  id: string;
  name: string;
  profileId: string;
}
export interface ICrmWorkspaceEmployeeProfile extends ICrmWorkspaceParticipant {
  canTrain: boolean;
  workPayout?: {
    wallets: { id: string; title: string }[];
    selectedWalletId?: string;
    bankStoreId: string;
  };
  training?: ICrmWorkspaceEmployeeTraining;
}

export interface ICrmWorkspaceEmployeeListItem extends ICrmWorkspaceParticipant {
  profile?: Pick<ISocialProfile, "title" | "subtitle" | "slug" | "variant">;
}

export interface ICrmWorkspaceEmployeePage {
  total: number;
  items: ICrmWorkspaceEmployeeListItem[];
  nextOffset?: number;
}

export interface ICrmWorkspaceEmployeeChat {
  id: string;
  profileId: string;
  chatId: string;
  threadId: string;
}
export interface ICrmWorkspaceEmployeeTraining extends Omit<
  ICrmWorkspaceEmployeeChat,
  "id"
> {
  actorProfile: ISocialProfile;
  threads: Array<{ id: string; title: string }>;
}
export interface ICrmWorkspaceOptions {
  participants: ICrmWorkspaceParticipant[];
  canManageEmployees: boolean;
  employees: ICrmWorkspaceEmployee[];
  stageModelsByAssignee?: Record<
    string,
    { text: string[]; image: string[]; decision: string[] }
  >;
  offers?: ICrmWorkspaceOffer[];
  products?: ICrmWorkspaceProduct[];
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
  assignmentCandidates?: ICrmWorkspaceParticipant[];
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
export interface ICrmWorkspaceStoreQuery extends z.input<
  typeof crmWorkspaceStoreListSchema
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

export interface ICrmWorkspaceResults {
  createEmployee: { kind: "create-employee"; data: ICrmWorkspaceEmployeeChat };
  setEmployeeWorkWallet: {
    kind: "set-employee-work-wallet";
    data: { id: string; walletId: string };
  };
  openEmployeeChat: {
    kind: "open-employee-chat";
    data: ICrmWorkspaceEmployeeChat;
  };
  createEmployeeThread: {
    kind: "create-employee-thread";
    data: ICrmWorkspaceEmployeeChat;
  };
  joinTaskChat: {
    kind: "join-task-chat";
    data: { id: string; chatId: string; threadId: string };
  };
  openOrderWork: { kind: "open-order-work"; data: { id: string } };
  askOffer: {
    kind: "start-work";
    data: { id: string; chatId: string; threadId: string };
  };
  addOffer: {
    kind: "start-work";
    data: { id: string; chatId: string; threadId: string };
  };
  fulfill: { kind: "fulfill"; data: IOrderPhysicalEvent };
  createFunnel: { kind: "save"; data: ICrmWorkspaceFunnel };
  saveFunnelSettings: {
    kind: "save-funnel-settings";
    data: ICrmWorkspaceFunnel;
  };
  createFunnelStage: { kind: "save-funnel-stage"; data: ICrmWorkspaceFunnel };
  updateFunnelStage: { kind: "save-funnel-stage"; data: ICrmWorkspaceFunnel };
  moveFunnelStage: { kind: "move-funnel-stage"; data: ICrmWorkspaceFunnel };
  deleteFunnelStage: { kind: "delete-funnel-stage"; data: ICrmWorkspaceFunnel };
  transition: { kind: "transition"; data: ICrmWorkspaceTask };
  assign: { kind: "assign"; data: ICrmWorkspaceTask };
}
