import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, parseFilterGroups } from "@sps/shared-backend-api";
import { createServices as createEcommerceServices } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { createService as createEventExecutions } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { createService as createStoreGrants } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/app/api/src/lib/bootstrap";
import { createTaskEvents } from "../../../startup/crm/task/stages";
import { createServices as createSocialServices } from "@sps/social/backend/app/api/src/lib/services";
import { createServices as createCrmServices } from "@sps/crm/backend/app/api/src/lib/services";
import { Table } from "@sps/crm/models/task/backend/repository/database";
import {
  serviceFunnelAssignee,
  type TActorKind,
  type IFunnelDefinition,
} from "@sps/crm/models/funnel/sdk/model";
import type {
  ITaskEventDetail,
  TTaskEventKind,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import {
  applyTaskStageDecisionSchema,
  applyTimerSchema,
  assignTaskSchema,
  attachTaskFunnelSchema,
  attachTaskOrderSchema,
  attachTaskOfferSchema,
  closeTaskSchema,
  customerTaskActivitySchema,
  getTaskWorkSchema,
  isStoreEmployeeTraining,
  listDueTasksSchema,
  listTasksSchema,
  openTaskSchema,
  recordTaskEvidenceSchema,
  resumeCustomerWorkSchema,
  taskHistorySchema,
  taskScopeSchema,
  transferTaskCustomerSchema,
  transitionTaskSchema,
  type IAdminRecord,
  type IApplyTaskStageDecision,
  type IApplyTimer,
  type IModel,
  type ITaskParticipantStore,
  type IAssignTask,
  type IAttachTaskFunnel,
  type IAttachTaskOrder,
  type IAttachTaskOffer,
  type ICloseTask,
  type IGetTaskWork,
  type IListDueTasks,
  type IListTasks,
  type IOpenTask,
  type IRecordTaskEvidence,
  type IResumeCustomerWork,
  type ITaskHistory,
  type ITaskScope,
  type ITransferTaskCustomer,
  type ITransitionTask,
  type TCustomerTaskActivity,
  type TTaskEvidence,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { Repository } from "@sps/crm/models/task/backend/app/api/src/lib/repository";
import {
  assertAssignment,
  assertEvidence,
  assertOpen,
  clearWaiting,
  closeTask,
  enterStage,
  getStage,
  nextTimer,
  nextServiceStage,
  operationDigest,
  trainEmployeeStage,
} from "./utils";

type TTask = { [K in keyof IModel]: IModel[K] };
type TRawTask = typeof Table.$inferSelect;
type TTaskPatch = Partial<TTask>;
type TServiceManagerCheck = (
  actorId: string,
  task: Pick<TTask, "storeId" | "customerId">,
) => Promise<boolean>;

const linkedTaskFilterColumns = new Set([
  "storeId",
  "funnelId",
  "customerId",
  "assigneeId",
  "offerId",
  "productId",
  "orderId",
]);

interface ICommand extends ITaskScope {
  expectedRevision: number;
  actorId: string;
  operationKey: string;
  causeId?: string;
  causeType?: "task-event" | "request";
  evidenceReference?: string;
}

interface IAudit {
  id?: string;
  pending?: boolean;
  queuedAt?: Date;
  operationKey: string;
  operationDigest: string;
  actorKind?: TActorKind;
  causeId?: string;
  causeType?: "task-event" | "request";
  evidenceReference?: string;
}

interface IAction {
  patch: TTaskPatch;
  detail: ITaskEventDetail;
  actorKind?: TActorKind;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<TTask> {
  get module() {
    return this.appAssembly.getOrCreate(createCrmServices);
  }

  private get stages() {
    return this.appAssembly.getOrCreate(createTaskEvents);
  }

  get ecommerce() {
    return this.appAssembly.getOrCreate(createEcommerceServices);
  }

  private owner() {
    return this.repository as Repository;
  }

  private participantStore?: ITaskParticipantStore;

  private onOrderTaskCompleted?: (task: TTask) => Promise<void>;

  private canManageService?: TServiceManagerCheck;

  configureServiceManager(check: TServiceManagerCheck) {
    this.canManageService = check;
  }

  private async finishCompletedOrder(task: TTask, patch: TTaskPatch) {
    if (task.orderId && patch.outcome === "completed") {
      await this.onOrderTaskCompleted?.(task);
    }
  }

  configureOrderCompletion(complete: (task: TTask) => Promise<void>) {
    this.onOrderTaskCompleted = complete;
  }

  configureParticipants(store: ITaskParticipantStore) {
    this.participantStore = store;
    return this;
  }

  private get participants() {
    if (!this.participantStore) {
      throw new Error(
        "Configuration error. CRM task participants require the owning subject service",
      );
    }
    return this.participantStore;
  }

  private async project(rows: TRawTask[]): Promise<TTask[]> {
    return (await this.projectAdminRecords(rows)).map((row) => {
      const { customerId, funnelId, publicationId, storeId } = row;
      if (!customerId || !funnelId || !publicationId || !storeId) {
        throw new Error(
          `Consistency error. Task ${row.id} has no funnel or customer`,
        );
      }
      return { ...row, customerId, funnelId, publicationId, storeId };
    });
  }

  private async projectAdminRecords(rows: TRawTask[]): Promise<IAdminRecord[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map((row) => row.id);
    const [scopes, participants, commerce] = await Promise.all([
      this.ecommerce.storesToCrmModuleFunnels.taskScopes({
        taskIds: ids,
        primaryOnly: true,
      }),
      this.participants.getForTasks(ids),
      this.ecommerce.ordersToCrmModuleTasks.repository.commerce(ids),
    ]);
    const scopesById = new Map(scopes.map((scope) => [scope.taskId, scope]));
    const primaryById = new Map<string, ITaskEventDetail>();
    for (const entry of await this.stages.projectReferences(
      commerce.selectionHistory,
    )) {
      const primary = primaryById.get(entry.taskId) ?? {};
      primary.offerId ??= entry.detail.offerId;
      primary.productId ??= entry.detail.productId;
      primary.orderId ??= entry.detail.orderId;
      primaryById.set(entry.taskId, primary);
    }
    return rows.map((row) => {
      const participant = participants.get(row.id);
      const scope = scopesById.get(row.id);
      const offers = commerce.offers.filter((offer) => offer.taskId === row.id);
      const orders = commerce.orders.filter((order) => order.taskId === row.id);
      const opening = primaryById.get(row.id);
      return {
        ...row,
        customerId: participant?.customerId ?? null,
        assigneeId: participant?.assigneeId ?? null,
        assignedAgentId:
          row.assigneeKind === "ai"
            ? (participant?.assigneeId ?? null)
            : (participant?.assignedAgentId ?? null),
        storeId: scope?.storeId ?? null,
        funnelId: scope?.funnelId ?? null,
        publicationId: scope?.funnelId ?? null,
        offerId: opening?.offerId ?? offers[0]?.offerId ?? null,
        productId: opening?.productId ?? offers[0]?.productId ?? null,
        orderId: opening?.orderId ?? orders[0]?.orderId ?? null,
        offerIds: offers.map((o) => o.offerId),
        orderIds: orders.map((o) => o.orderId),
      };
    });
  }

  private async linkedTaskIds(
    column: string,
    value: string,
  ): Promise<string[] | undefined> {
    if (column === "customerId" || column === "assigneeId") {
      return this.participants.listTaskIds({ [column]: value });
    }
    if (column === "storeId" || column === "funnelId") {
      const scopes = await this.ecommerce.storesToCrmModuleFunnels.taskScopes({
        [column]: value,
        primaryOnly: column === "storeId",
      });
      return scopes.map((s) => s.taskId);
    }
    if (
      column === "orderId" ||
      column === "offerId" ||
      column === "productId"
    ) {
      const rows =
        await this.ecommerce.ordersToCrmModuleTasks.repository.byCommerce(
          column,
          [value],
        );
      return rows.map((row) => row.taskId);
    }
    return undefined;
  }

  private async query(props?: Parameters<CRUDService<TTask>["find"]>[0]) {
    const groups = parseFilterGroups(props?.params?.filters);
    const and: typeof groups.and = [];
    for (const filter of groups.and) {
      if (!linkedTaskFilterColumns.has(filter?.column)) {
        and.push(filter);
        continue;
      }
      if (filter.method !== "eq" && filter.method !== "inArray") {
        throw new Error(
          `Validation error. Unsupported relation filter ${filter.column}.${filter.method}`,
        );
      }
      const values = Array.isArray(filter.value)
        ? filter.value
        : [filter.value];
      const ids = new Set<string>();
      for (const value of values) {
        const linked = await this.linkedTaskIds(filter.column, String(value));
        for (const id of linked ?? []) {
          ids.add(id);
        }
      }
      and.push({ column: "id", method: "inArray", value: [...ids] });
    }

    const linked = groups.or.filter(({ column }) =>
      linkedTaskFilterColumns.has(column),
    );
    if (!linked.length) {
      const filters = { and, ...(groups.or.length ? { or: groups.or } : {}) };
      return { ...props, params: { ...props?.params, filters } };
    }

    const physical = groups.or.filter(
      ({ column }) => !linkedTaskFilterColumns.has(column),
    );
    const ids = new Set<string>();
    for (const { column, value } of linked) {
      const matches = await this.linkedTaskIds(column, value);
      for (const id of matches ?? []) {
        ids.add(id);
      }
    }
    if (physical.length) {
      const matches = await super.find({
        params: { filters: { and, or: physical } },
      });
      for (const { id } of matches) {
        ids.add(id);
      }
    }
    const filter = {
      column: "id",
      method: "inArray" as const,
      value: [...ids],
    };
    const filters = { and: [...and, filter] };
    return { ...props, params: { ...props?.params, filters } };
  }

  override async find(props?: Parameters<CRUDService<TTask>["find"]>[0]) {
    const query = await this.query(props);
    const rows = await super.find(query);
    return this.project(rows);
  }

  async findAdminRecords(props?: Parameters<CRUDService<TTask>["find"]>[0]) {
    const query = await this.query(props);
    return this.projectAdminRecords(await super.find(query));
  }

  override async count(props?: Parameters<CRUDService<TTask>["count"]>[0]) {
    const query = await this.query(props);
    return super.count(query);
  }

  override async findById(input: { id: string }) {
    const row = await super.findById(input);
    const [task] = await this.project(row ? [row] : []);
    return task ?? null;
  }

  private async revise(id: string, patch: TTaskPatch) {
    const { customerId, assigneeId, assignedAgentId, ...fields } = patch;
    if (customerId !== undefined) {
      await this.participants.setCustomer(id, customerId);
    }
    if (assigneeId !== undefined) {
      await this.participants.setAssignee(
        id,
        assigneeId,
        Boolean(assignedAgentId),
      );
    }
    const row = await this.owner().revise(id, fields);
    const [task] = await this.project([row]);
    return task;
  }

  private async requireTask(scope: ITaskScope, lock = false) {
    const owner = this.owner();
    const found = await this.findById({ id: scope.taskId });
    let task = found?.storeId === scope.storeId ? found : null;
    if (task && lock) {
      await this.ecommerce.storesToCrmModuleFunnels.lock(
        task.storeId,
        task.funnelId,
        "share",
      );
      const locked = await owner.scoped(scope, true);
      const [current] = await this.project(locked ? [locked] : []);
      task = current;
    }
    if (!task) {
      throw new Error("Not Found error. Task does not exist in this store");
    }
    return task;
  }

  async openingSubjectId(task: Pick<TTask, "id" | "customerId">) {
    const participants = await this.participants.getForTasks([task.id]);
    return participants.get(task.id)?.openedById ?? task.customerId;
  }

  async get(input: ITaskScope) {
    return this.requireTask(taskScopeSchema.parse(input));
  }

  async attachFunnel(input: IAttachTaskFunnel) {
    const data = attachTaskFunnelSchema.parse(input);
    return this.withTask(data, (task) =>
      this.ecommerce.storesToCrmModuleFunnels.linkTask(data.funnelId, task.id),
    );
  }

  async withTask<T>(input: ITaskScope, operation: (task: TTask) => Promise<T>) {
    const scope = taskScopeSchema.parse(input);
    return this.owner().transaction(async () => {
      const task = await this.requireTask(scope, true);
      return operation(task);
    });
  }

  private async funnel(task: TTask) {
    return this.ecommerce.storesToCrmModuleFunnels.current(
      task.storeId,
      task.funnelId,
    );
  }

  async getFunnel(input: ITaskScope) {
    const task = await this.get(input);
    const funnel = await this.funnel(task);
    const retained = await this.stages.retainedStages(
      task.id,
      funnel.definition.stages.map((stage) => stage.id),
      task.status === "closed",
    );
    if (!retained.length) {
      return funnel;
    }
    return {
      ...funnel,
      definition: {
        ...funnel.definition,
        stages: [...funnel.definition.stages, ...retained],
      },
    };
  }

  async getWork(input: IGetTaskWork) {
    return this.readWork(input);
  }

  async withWork<T>(
    input: IGetTaskWork,
    operation: (work: Awaited<ReturnType<Service["getWork"]>>) => Promise<T>,
  ) {
    return this.owner().transaction(async () => {
      const work = await this.readWork(input, true);
      return operation(work);
    });
  }

  async assignmentForWork(
    task: TTask,
    eventId: string | undefined,
    assigneeId: string,
    assignmentRevision: number,
    messageId?: string,
  ) {
    if (task.assignmentRevision === assignmentRevision) return task;
    // A handover changes future intake. An already accepted execution keeps
    // its original executor for this event and the stage entered by its Decision.
    if (
      (!eventId && !messageId) ||
      task.status === "closed" ||
      !task.assigneeId ||
      task.assignedAgentId !== assigneeId ||
      assignmentRevision >= task.assignmentRevision ||
      (task.assignmentExpiresAt && task.assignmentExpiresAt <= new Date()) ||
      (await this.funnel(task)).kind !== "individual-service"
    )
      return task;
    const [stage, event] = await Promise.all([
      this.stages.stateForTask(task.id, task.stageId),
      !messageId && eventId ? this.stages.findById({ id: eventId }) : undefined,
    ]);
    if (
      !stage ||
      stage.variant !== "current" ||
      (!messageId &&
        (!event?.pending ||
          event.taskId !== task.id ||
          event.assignmentRevision !== assignmentRevision))
    )
      return task;
    if (event?.kind === "stage-entry") {
      const visitKey = `stage-entry:${stage.id}:${stage.revision}`;
      if (
        event.actorKind !== "system" ||
        event.causeId !== stage.id ||
        (event.operationKey !== visitKey &&
          event.operationKey !== `${visitKey}:${assignmentRevision}`)
      )
        return task;
    } else if (event?.kind === "customer-work-resumed") {
      if (
        event.actorKind !== "system" ||
        !event.detail.messageId ||
        event.detail.evidence?.kind !== "external-event" ||
        !task.orderId ||
        !event.causeId ||
        event.causeId !== event.detail.evidence.referenceId ||
        event.operationKey !==
          `system-reply:${event.causeId}:${task.stageId}:${assignmentRevision}`
      )
        return task;
      const order = await this.ecommerce.order.work.findByOrder(task.orderId);
      if (
        order?.kind !== "individual-service" ||
        order.taskId !== task.id ||
        order.customerId !== task.customerId ||
        order.storeId !== task.storeId ||
        order.state === "canceled" ||
        order.paid?.id !== event.causeId
      )
        return task;
    } else if (!messageId) {
      return task;
    }
    const executions = this.appAssembly.getOrCreate(createEventExecutions);
    const accepted = await executions.repository.acceptedWork({
      eventKind:
        event?.kind === "stage-entry" || event?.kind === "customer-work-resumed"
          ? event.kind
          : "customer-message",
      messageId: messageId ?? event?.detail.messageId,
      taskId: task.id,
      stageStateId: stage.id,
      stageRevision: stage.revision,
      customerId: task.customerId,
      eventId: (messageId ?? eventId)!,
      assigneeId,
      assignmentRevision,
      publicationId: task.publicationId,
    });
    return accepted
      ? { ...task, assigneeId, assigneeKind: "ai" as const, assignmentRevision }
      : task;
  }

  private async readWork(input: IGetTaskWork, lock = false) {
    const data = getTaskWorkSchema.parse(input);
    const current = await this.requireTask(data, lock);
    const task = await this.assignmentForWork(
      current,
      data.eventId ?? data.acceptedEventId,
      data.assigneeId,
      data.expectedAssignmentRevision,
      data.messageId ?? data.acceptedMessageId,
    );
    const entry =
      !data.messageId && data.eventId
        ? await this.stages.findById({ id: data.eventId })
        : undefined;
    if (entry && entry.taskId !== task.id) {
      throw new Error(
        "Conflict error. The work event belongs to a different task",
      );
    }
    const now = new Date();
    if (task.assignmentRevision !== data.expectedAssignmentRevision) {
      throw new Error("Conflict error. The task assignment has changed");
    }
    const funnel = await this.funnel(task);
    const employeeTraining = isStoreEmployeeTraining(task.openingKey);
    const stage = employeeTraining
      ? trainEmployeeStage(task.stageId)
      : getStage(funnel.definition, task.stageId);
    if (
      !employeeTraining &&
      funnel.kind === "individual-service" &&
      (!data.assigneeId ||
        data.assigneeId !== task.assignedAgentId ||
        task.assigneeKind !== "ai")
    ) {
      throw new Error(
        "Permission error. Service work requires the configured funnel employee",
      );
    }
    if (task.status !== "active") {
      const currentWorkDecision =
        task.status === "waiting" &&
        !data.eventId &&
        funnel.kind === "individual-service" &&
        !employeeTraining &&
        !stage.behavior;
      const pendingEvent =
        entry?.pending &&
        ["stage-entry", "customer-work-resumed", "stage-check"].includes(
          entry.kind,
        ) &&
        entry.detail.stageId === task.stageId &&
        entry.assignmentRevision === task.assignmentRevision;
      if (
        (!data.messageId && !currentWorkDecision && !pendingEvent) ||
        (task.timer?.kind === "deadline" &&
          task.deadlineAt &&
          task.deadlineAt <= now &&
          stage.waiting?.deadlineSeconds !== undefined)
      ) {
        throw new Error("Conflict error. The task is not accepting work");
      }
    }
    if (
      data.expectedRevision !== undefined &&
      task.revision !== data.expectedRevision
    ) {
      throw new Error("Conflict error. The task revision has changed");
    }

    assertAssignment(
      task,
      data.assigneeId,
      data.expectedAssignmentRevision,
      now,
    );
    const stageStates = await this.stages.stageStates(task.id);
    if (!employeeTraining && stageStates[task.stageId] !== "current") {
      throw new Error(
        "Conflict error. Task stage has changed. Reload the task",
      );
    }
    return {
      task,
      stage,
      stageStates,
      serviceStages:
        !employeeTraining && funnel.kind === "individual-service"
          ? funnel.definition.stages
              .filter(({ id, archived }) => !archived && stageStates[id])
              .map(({ id, name, output }) => ({
                name,
                state: stageStates[id],
                output: output ?? "chat",
              }))
          : undefined,
      event: entry,
      isConsultation: funnel.kind === "consultation",
      isServiceOrder: !employeeTraining && funnel.kind === "individual-service",
      maintenanceSourceId: employeeTraining
        ? undefined
        : funnel.definition.maintenanceSourceId,
    };
  }

  async list(input: IListTasks, allowedTaskIds?: ReadonlySet<string>) {
    const data = listTasksSchema.parse(input);
    const scopes = await this.ecommerce.storesToCrmModuleFunnels.taskScopes({
      storeId: data.storeId,
      funnelId: data.funnelId,
      primaryOnly: !data.funnelId,
    });
    let ids = scopes.map((scope) => scope.taskId);
    if (allowedTaskIds) {
      ids = ids.filter((id) => allowedTaskIds.has(id));
    }
    for (const column of ["customerId", "assigneeId", "orderId"] as const) {
      const value = data[column];
      if (value) {
        const matched = new Set(await this.linkedTaskIds(column, value));
        ids = ids.filter((id) => matched.has(id));
      }
    }
    // Workspace cards require a customer. Incomplete historic rows are
    // accessible in the admin records view and must not consume a page slot.
    const people = await this.participants.getForTasks(ids);
    ids = ids.filter((id) => people.has(id));
    let searchIds: string[] = [];
    if (data.search) {
      const needle = data.search.toLowerCase();
      const commerce =
        await this.ecommerce.ordersToCrmModuleTasks.repository.commerce(ids);
      searchIds = [...people]
        .filter(([, person]) => person.customerId.includes(needle))
        .map(([id]) => id);
      searchIds.push(
        ...commerce.orders
          .filter((order) => order.orderId.includes(needle))
          .map((order) => order.taskId),
      );
    }
    const page = await this.owner().list(data, new Date(), ids, searchIds);
    const items = await this.project(page.items);
    return { ...page, items };
  }

  async history(input: ITaskHistory) {
    const data = taskHistorySchema.parse(input);
    const task = await this.requireTask(data);
    return this.stages.page(task.id, data);
  }

  async listDue(input: IListDueTasks) {
    const { storeId, limit = 50 } = listDueTasksSchema.parse(input);
    const scopes = await this.ecommerce.storesToCrmModuleFunnels.taskScopes({
      storeId,
      primaryOnly: true,
    });
    const rows = await this.owner().due(
      scopes.map((s) => s.taskId),
      limit,
      new Date(),
    );
    return this.project(rows);
  }

  async listDueForWorker(input: { limit?: number } = {}) {
    const { limit = 50 } = listDueTasksSchema
      .omit({ storeId: true })
      .parse(input);
    const rows = await this.owner().dueForWorker(limit, new Date());
    return this.project(rows);
  }

  private async validateOrder(
    storeId: string,
    orderId: string,
    selection: {
      productId?: string | null;
      offerId?: string | null;
      offerIds?: string[];
    },
  ) {
    await this.ecommerce.ordersToCrmModuleTasks.repository.lockOrder(
      storeId,
      orderId,
    );
    const ecommerce = this.ecommerce;
    const [relation] = await ecommerce.storesToOrders.find({
      params: {
        limit: 1,
        filters: {
          and: [
            { column: "orderId", method: "eq", value: orderId },
            { column: "storeId", method: "eq", value: storeId },
          ],
        },
      },
    });
    if (!relation) {
      throw new Error("Not Found error. Order does not exist in this store");
    }

    if (
      !selection.productId &&
      !selection.offerId &&
      !selection.offerIds?.length
    ) {
      return;
    }
    const lines = await ecommerce.ordersToProducts.find({
      params: {
        filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
      },
    });
    if (
      selection.offerIds?.length &&
      !lines.some(
        (line) => line.offerId && selection.offerIds!.includes(line.offerId),
      )
    ) {
      throw new Error("Conflict error. Order does not contain a task offer");
    }
    if (
      !lines.some(
        (line) =>
          (!selection.offerId || line.offerId === selection.offerId) &&
          (!selection.productId || line.productId === selection.productId),
      )
    ) {
      throw new Error(
        "Conflict error. Order does not contain the task product or offer",
      );
    }
  }

  private async append(
    task: TTask,
    kind: TTaskEventKind,
    audit: IAudit,
    detail: ITaskEventDetail,
  ) {
    const states = this.stages;
    if (
      (kind === "transitioned" || kind === "deadline-reached") &&
      detail.previousStageId
    ) {
      const previousState =
        task.status === "closed" && task.outcome !== "completed"
          ? "closed"
          : "completed";
      await states.setStageState(task, detail.previousStageId, previousState);
      if (task.status !== "closed") {
        await states.setStageState(task, task.stageId, "current");
      }
    } else if (kind === "closed" || kind === "deadline-reached") {
      const terminal = task.outcome === "completed" ? "completed" : "closed";
      await states.setStageState(task, task.stageId, terminal);
    }
    const stage = await states.stageForTask(task.id, task.stageId);
    const event = await states.append({
      taskId: task.id,
      stageId: stage.id,
      status: task.status,
      comment:
        detail.reason ??
        (detail.evidence?.kind === "manual" ? detail.evidence.reason : null),
      revision: task.revision,
      assignmentRevision: task.assignmentRevision,
      kind,
      ...audit,
      detail,
    });
    return event;
  }

  async open(input: IOpenTask) {
    if (isStoreEmployeeTraining(input.operationKey?.trim())) {
      throw new Error("Validation error. This opening key is reserved");
    }
    return this.openConversation(input, false);
  }

  async openEmployeeTraining(
    input: Omit<IOpenTask, "productId" | "offerId" | "orderId" | "formId">,
  ) {
    if (
      !isStoreEmployeeTraining(input.operationKey) ||
      input.actorId !== input.customerId
    ) {
      throw new Error("Validation error. Invalid employee training task");
    }
    return this.openConversation(input, true);
  }

  private async openConversation(input: IOpenTask, employeeTraining: boolean) {
    const data = openTaskSchema.parse(input);
    const { expectedFunnelRevision, ...opening } = data;
    const digest = operationDigest("opened", opening);
    const owner = this.owner();
    return owner.transaction(async () => {
      await owner.lockOpening(data.storeId, data.operationKey);
      const [previous] = await this.find({
        params: {
          limit: 1,
          filters: {
            and: [
              { column: "storeId", method: "eq", value: data.storeId },
              { column: "openingKey", method: "eq", value: data.operationKey },
            ],
          },
        },
      });
      if (previous) {
        if (previous.openingDigest !== digest) {
          throw new Error(
            "Conflict error. Opening key already belongs to another request",
          );
        }
        return previous;
      }

      await this.ecommerce.storesToCrmModuleFunnels.lock(
        data.storeId,
        data.funnelId,
        "share",
      );
      const funnel = await this.ecommerce.storesToCrmModuleFunnels.current(
        data.storeId,
        data.funnelId,
      );
      if (
        expectedFunnelRevision !== undefined &&
        expectedFunnelRevision !== funnel.revision
      ) {
        throw new Error(
          "Conflict error. Reload the funnel before opening a task",
        );
      }
      let selection: Awaited<
        ReturnType<
          typeof this.ecommerce.storesToProductsToCrmModuleFunnels.resolveSelection
        >
      > = {
        productId: undefined,
        offerId: undefined,
      };
      if (employeeTraining) {
        if (
          data.productId ||
          data.offerId ||
          data.orderId ||
          data.formId ||
          funnel.definition.maintenanceSourceId
        ) {
          throw new Error(
            "Validation error. Employee training requires a store funnel without products or orders",
          );
        }
      } else {
        selection =
          await this.ecommerce.storesToProductsToCrmModuleFunnels.resolveSelection(
            data,
          );
        this.module.funnel.assertApplicable(funnel.bindings, {
          formId: data.formId,
        });
        if (funnel.kind === "individual-service" && selection.productId) {
          const assigned =
            await this.ecommerce.storesToProductsToCrmModuleFunnels.forProduct({
              storeId: data.storeId,
              productId: selection.productId,
            });
          if (assigned !== funnel.id)
            throw new Error(
              "Conflict error. The selected product belongs to a different funnel",
            );
        }
        if (data.orderId) {
          await this.validateOrder(data.storeId, data.orderId, selection);
        }
      }
      const stage = getStage(
        funnel.definition,
        funnel.definition.initialStageId,
      );
      const id = randomUUID();
      const row = await owner.open({
        id,
        ...enterStage(
          id,
          employeeTraining ? trainEmployeeStage(stage.id) : stage,
          1,
          0,
          new Date(),
          funnel.kind !== "individual-service",
        ),
        openingDigest: digest,
        openingKey: data.operationKey,
      });
      await this.ecommerce.storesToCrmModuleFunnels.linkTask(funnel.id, row.id);
      await this.participants.setCustomer(row.id, data.customerId);
      if (data.actorId !== data.customerId) {
        await this.participants.setOpenedBy(row.id, data.actorId);
      }
      if (funnel.kind === "individual-service" && !employeeTraining) {
        const agent = serviceFunnelAssignee(funnel.definition);
        let managerId = await createStoreGrants(
          this.appAssembly,
        ).repository.humanOwner(data.storeId);
        if (
          !managerId &&
          data.actorId !== data.customerId &&
          (await this.canManageService?.(data.actorId, data))
        ) {
          managerId = data.actorId;
        }
        const subjectIds = [agent, managerId].filter((id): id is string =>
          Boolean(id),
        );
        await this.participants.linkParticipants(row.id, subjectIds);
      }
      if (selection.offerId) {
        await this.ecommerce.storesToProductsToCrmModuleTasks.create({
          data: {
            taskId: row.id,
            offerId: selection.offerId,
            variant: "opening",
          },
        });
      }
      if (data.orderId) {
        await this.ecommerce.ordersToCrmModuleTasks.create({
          data: { taskId: row.id, orderId: data.orderId, variant: "opening" },
        });
      }
      const [task] = await this.project([row]);
      const activeStages = employeeTraining
        ? [stage]
        : funnel.definition.stages.filter((entry) => !entry.archived);
      const stageKeys = activeStages.map((entry) => entry.id);
      await this.stages.addStages(task, funnel.id, stageKeys);
      await this.append(
        task,
        "opened",
        {
          causeId: data.causeId,
          causeType: data.causeType,
          evidenceReference: data.evidenceReference,
          operationKey: data.operationKey,
          operationDigest: digest,
        },
        {
          publicationId: funnel.id,
          stageId: stage.id,
          formId: data.formId,
        },
      );
      return task;
    });
  }

  private async change(
    data: ICommand,
    kind: TTaskEventKind,
    action: (task: TTask, now: Date) => Promise<IAction | null>,
    options?: { allowClosed?: boolean },
  ) {
    const digest = operationDigest(kind, data);
    const owner = this.owner();
    return owner.transaction(async () => {
      const task = await this.requireTask(data, true);
      const previous = await this.stages.byOperation(
        task.id,
        data.operationKey,
      );
      if (previous) {
        if (previous.operationDigest !== digest) {
          throw new Error(
            "Conflict error. Task operation key already belongs to another request",
          );
        }
        return task;
      }
      if (task.revision !== data.expectedRevision) {
        throw new Error("Conflict error. Reload the task before changing it");
      }

      if (!options?.allowClosed) {
        assertOpen(task);
      }
      const now = new Date();
      const mutation = await action(task, now);
      if (!mutation) {
        return task;
      }
      const { patch, detail, actorKind } = mutation;
      const revised = await this.revise(task.id, {
        ...patch,
        revision: task.revision + 1,
        updatedAt: now,
      });
      await this.append(
        revised,
        kind,
        {
          actorKind,
          ...(kind === "customer-work-resumed" && {
            pending: true,
            queuedAt: now,
          }),
          causeId: data.causeId,
          causeType: data.causeType,
          evidenceReference: data.evidenceReference,
          operationKey: data.operationKey,
          operationDigest: digest,
        },
        { stageId: revised.stageId, ...detail },
      );
      await this.finishCompletedOrder(revised, patch);
      return revised;
    });
  }

  async assign(
    input: IAssignTask,
    actorKind: "manager" | "system" = "manager",
    assignmentMode?: "stage",
  ) {
    const data = assignTaskSchema.parse(input);
    return this.change(data, "assigned", async (task, now) => {
      const funnel = await this.funnel(task);
      const serviceOrder =
        funnel.kind === "individual-service" &&
        !isStoreEmployeeTraining(task.openingKey);
      if (serviceOrder) {
        const agentId = task.assignedAgentId;
        if (data.assigneeKind === "human") {
          if (
            !agentId ||
            data.assigneeId !== data.actorId ||
            data.actorId === task.customerId ||
            actorKind !== "manager" ||
            (task.assigneeKind === "human" &&
              task.assigneeId !== data.actorId) ||
            !(await this.canManageService?.(data.actorId, task))
          ) {
            throw new Error(
              "Permission error. Only a store administrator can take this service task",
            );
          }
        } else if (
          !agentId ||
          data.assigneeId !== agentId ||
          (task.assigneeKind === "human" &&
            (data.actorId !== task.assigneeId ||
              actorKind !== "manager" ||
              !(await this.canManageService?.(data.actorId, task))))
        ) {
          throw new Error(
            "Permission error. Only the assigned service employee can resume work",
          );
        }
      }
      const assignmentRevision = task.assignmentRevision + 1;
      const assignmentExpiresAt = data.assignmentExpiresAt
        ? new Date(data.assignmentExpiresAt)
        : null;
      if (assignmentExpiresAt && assignmentExpiresAt <= now) {
        throw new Error(
          "Validation error. Assignment expiry must be in the future",
        );
      }

      if (
        serviceOrder &&
        task.assigneeId === data.assigneeId &&
        task.assigneeKind === data.assigneeKind
      ) {
        if (
          actorKind !== "system" &&
          !(await this.canManageService?.(data.actorId, task))
        ) {
          throw new Error(
            "Permission error. Only a store administrator can change this assignment",
          );
        }
        if (
          task.assignmentExpiresAt?.getTime() === assignmentExpiresAt?.getTime()
        ) {
          return null;
        }
      }

      const patch: TTaskPatch = {
        assigneeId: data.assigneeId,
        assigneeKind: data.assigneeKind,
        assignmentRevision,
        assignmentExpiresAt,
      };
      if (serviceOrder) {
        patch.assignedAgentId = task.assignedAgentId;
      }
      if (
        serviceOrder &&
        task.status === "waiting" &&
        data.assigneeKind === "human"
      ) {
        Object.assign(patch, {
          deadlineAt: null,
          nextActionAt: null,
          timer: null,
        });
      } else if (task.waitingSince && task.waitingRevision && task.timer) {
        const stage = getStage(funnel.definition, task.stageId);
        if (stage.waiting) {
          const remindersSent =
            task.timer.kind === "reminder"
              ? task.timer.number - 1
              : (stage.waiting?.reminderSeconds.length ?? 0);
          Object.assign(
            patch,
            nextTimer(
              task.id,
              stage,
              task.waitingSince,
              task.waitingRevision,
              assignmentRevision,
              remindersSent,
              now,
            ),
          );
        } else {
          Object.assign(patch, clearWaiting(), { status: "active" });
        }
      }

      return {
        patch,
        detail: {
          assignmentMode,
        },
        actorKind,
      };
    });
  }

  private async nextStage(
    task: TTask,
    definition: IFunnelDefinition,
    requested?: string,
  ) {
    const progress = this.stages;
    const states = await progress.stageStates(task.id);
    if (states[task.stageId] !== "current") {
      throw new Error(
        "Conflict error. The selected stage is no longer current",
      );
    }
    const stages = definition.stages.filter((entry) => !entry.archived);
    const index = stages.findIndex((entry) => entry.id === requested);
    const candidates =
      index < 0 || (requested && states[requested] === "completed")
        ? stages
        : stages.slice(0, index + 1);
    const prerequisite = candidates.find(
      (entry) => states[entry.id] === "required",
    );
    if (
      prerequisite &&
      requested &&
      states[requested] === "pending" &&
      prerequisite.id !== requested
    ) {
      // Preserve the destination of the accepted action while an inserted stage runs.
      await progress.setStageState(task, requested, "required");
    }
    return prerequisite?.id ?? requested;
  }

  private async stageEvidence(task: TTask, evidence: TTaskEvidence) {
    if (evidence.kind !== "order-created") {
      return evidence;
    }
    const { orderTaskId, orderId } = evidence;
    const [funnel, orderTask, order, consultation] = await Promise.all([
      this.funnel(task),
      this.findById({ id: orderTaskId }),
      this.ecommerce.order.findById({ id: orderId }),
      this.ecommerce.ordersToCrmModuleTasks.repository.consultationForOrderTask(
        orderTaskId,
        task.id,
        orderId,
      ),
    ]);
    if (
      funnel.kind !== "consultation" ||
      task.orderId ||
      !order ||
      !orderTask ||
      !consultation ||
      orderTask.storeId !== task.storeId ||
      orderTask.customerId !== task.customerId
    ) {
      throw new Error(
        "Forbidden error. The order does not belong to this consultation",
      );
    }
    return { kind: "order-created" } as const;
  }

  async transition(input: ITransitionTask) {
    const data = transitionTaskSchema.parse(input);
    return this.change(data, "transitioned", async (task, now) => {
      const { definition, kind } = await this.funnel(task);
      const stage = getStage(definition, task.stageId);
      if (kind === "individual-service") {
        if (
          data.actionId !== "advance" ||
          data.evidence.kind !== "manual" ||
          task.assigneeKind !== "human" ||
          task.customerId === data.actorId ||
          !["manager", "human"].includes(data.actorKind) ||
          !(await this.canManageService?.(data.actorId, task))
        ) {
          throw new Error(
            "Forbidden error. The assigned administrator advances service stages",
          );
        }
        assertAssignment(
          task,
          data.actorId,
          data.expectedAssignmentRevision,
          now,
        );
        if (stage.invoiceAfterResult) {
          const order =
            task.orderId &&
            (await this.ecommerce.order.work.findByOrder(task.orderId));
          if (
            !order ||
            !order.paid ||
            order.orderId !== task.orderId ||
            order.taskId !== task.id ||
            order.storeId !== task.storeId ||
            order.customerId !== task.customerId
          ) {
            throw new Error(
              "Conflict error. The order payment has not been confirmed",
            );
          }
        }
        const states = await this.stages.stageStates(task.id);
        const next = nextServiceStage(definition, task.stageId, states);
        return {
          patch: next
            ? enterStage(
                task.id,
                next,
                task.revision + 1,
                task.assignmentRevision,
                now,
                false,
              )
            : closeTask("completed"),
          detail: {
            previousStageId: task.stageId,
            actionId: data.actionId,
            evidence: data.evidence,
          },
          actorKind: data.actorKind,
        };
      }
      if (
        task.deadlineAt &&
        task.deadlineAt <= now &&
        stage.waiting?.deadlineSeconds !== undefined
      ) {
        throw new Error("Conflict error. The task deadline has passed");
      }
      assertEvidence(
        task,
        data.actorId,
        data.actorKind,
        data.expectedAssignmentRevision,
        data.evidence,
        now,
      );
      const evidence = await this.stageEvidence(task, data.evidence);
      if (
        task.status === "waiting" &&
        task.expectedEvent !== data.evidence.kind &&
        data.evidence.kind !== "manual" &&
        data.evidence.kind !== "order-created"
      ) {
        throw new Error(
          "Conflict error. The task is waiting for a different event",
        );
      }

      const action = stage.actions.find((entry) => entry.id === data.actionId);
      if (
        !action ||
        !action.actors.includes(data.actorKind) ||
        !action.evidence.includes(data.evidence.kind) ||
        (action.deliveryStage &&
          (data.evidence.kind !== "delivery" ||
            data.evidence.stage !== action.deliveryStage))
      ) {
        throw new Error(
          "Forbidden error. This action and evidence are unavailable to the actor at this stage",
        );
      }

      let destination = action.nextStageId;
      if (destination || action.outcome === "completed") {
        destination = await this.nextStage(task, definition, destination);
      }
      let patch: TTaskPatch;
      if (destination) {
        const nextStage = getStage(definition, destination);
        patch = enterStage(
          task.id,
          nextStage,
          task.revision + 1,
          task.assignmentRevision,
          now,
        );
      } else if (action.outcome) {
        patch = closeTask(action.outcome);
      } else {
        throw new Error(
          "Internal error. The action has no destination or outcome",
        );
      }

      return {
        patch,
        detail: {
          previousStageId: task.stageId,
          actionId: action.id,
          evidence,
        },
        actorKind: data.actorKind,
      };
    });
  }

  async applyStageDecision(
    input: IApplyTaskStageDecision,
    acceptedEventId?: string,
    acceptedMessageId?: string,
  ) {
    const data = applyTaskStageDecisionSchema.parse(input);
    return this.withTask(data, async (currentTask) => {
      const task =
        (acceptedMessageId || acceptedEventId) &&
        data.assigneeId &&
        data.decision !== "deadline"
          ? await this.assignmentForWork(
              currentTask,
              acceptedEventId,
              data.assigneeId,
              data.expectedAssignmentRevision,
              acceptedMessageId,
            )
          : currentTask;
      if (
        task.status === "closed" ||
        task.stageId !== data.stageId ||
        task.revision !== data.expectedRevision ||
        task.assigneeId !== data.assigneeId ||
        task.assignmentRevision !== data.expectedAssignmentRevision
      ) {
        return { task, applied: false };
      }

      const { definition, kind } = await this.funnel(task);
      if (kind !== "individual-service") {
        throw new Error(
          "Conflict error. The task does not belong to a service funnel",
        );
      }
      if (
        !data.assigneeId ||
        task.assigneeKind !== "ai" ||
        data.assigneeId !== task.assignedAgentId ||
        (task.assignmentExpiresAt && task.assignmentExpiresAt <= new Date())
      ) {
        return { task, applied: false };
      }
      const stage = getStage(definition, task.stageId);
      const now = new Date();
      const overdue =
        task.timer?.kind === "deadline" &&
        task.deadlineAt &&
        task.deadlineAt <= now;
      if (
        (data.decision === "deadline" && !overdue) ||
        (data.decision === "advance" && overdue)
      ) {
        return { task, applied: false };
      }
      const progress = this.stages;
      const current = await progress.stateForTask(task.id, stage.id);
      if (current?.variant !== "current") {
        throw new Error(
          "Conflict error. The selected stage is no longer current",
        );
      }
      const advances = data.decision === "advance";
      const destination = advances ? data.destinationStageId : undefined;
      if (advances) {
        if (!data.assigneeId)
          throw new Error(
            "Forbidden error. The service stage requires an assigned Subject",
          );
        assertAssignment(
          task,
          data.assigneeId,
          data.expectedAssignmentRevision,
          now,
        );
        if (destination) {
          const states = await progress.stageStates(task.id);
          if (!["pending", "required"].includes(states[destination])) {
            throw new Error(
              "Conflict error. The destination stage is not pending",
            );
          }
        }
      }

      if (
        advances &&
        !destination &&
        task.orderId &&
        !(await this.ecommerce.order.work.readyToCompleteService({
          orderId: task.orderId,
          taskId: task.id,
          customerId: task.customerId,
          storeId: task.storeId,
        }))
      ) {
        return { task, applied: false };
      }
      const revision = task.revision + 1;
      const patch = destination
        ? enterStage(
            task.id,
            getStage(definition, destination),
            revision,
            currentTask.assignmentRevision,
            now,
            false,
          )
        : closeTask(advances ? "completed" : "closed-without-result");
      const updated = await this.revise(task.id, {
        ...patch,
        revision,
        updatedAt: now,
      });
      await progress.setStageState(
        updated,
        stage.id,
        advances ? "completed" : "closed",
      );
      if (destination) {
        await progress.setStageState(updated, destination, "current");
        await progress.recordStageVisit(updated);
      }
      await this.finishCompletedOrder(updated, patch);
      return { task: updated, applied: true };
    });
  }

  async recordEvidence(input: IRecordTaskEvidence) {
    const data = recordTaskEvidenceSchema.parse(input);
    return this.change(data, "evidence-recorded", async (task, now) => {
      if (task.deadlineAt && task.deadlineAt <= now) {
        throw new Error("Conflict error. The task deadline has passed");
      }
      assertEvidence(
        task,
        data.actorId,
        data.actorKind,
        data.expectedAssignmentRevision,
        data.evidence,
        now,
      );
      const evidence = await this.stageEvidence(task, data.evidence);
      const funnel = await this.funnel(task);
      const stage = getStage(funnel.definition, task.stageId);
      if (task.expectedEvent === data.evidence.kind) {
        throw new Error(
          "Validation error. Use a transition for the expected event",
        );
      }
      if (!stage.waiting?.completionEvidence.includes(data.evidence.kind)) {
        throw new Error(
          "Forbidden error. This stage does not accept the evidence",
        );
      }
      return {
        patch: {},
        detail: { evidence },
        actorKind: data.actorKind,
      };
    });
  }

  async resumeCustomerWork(input: IResumeCustomerWork) {
    const data = resumeCustomerWorkSchema.parse(input);
    const task = await this.change(
      data,
      "customer-work-resumed",
      async (current, now) => {
        assertAssignment(
          current,
          data.assigneeId,
          data.expectedAssignmentRevision,
          now,
        );
        if (
          current.status === "closed" ||
          current.assigneeKind !== "ai" ||
          (current.deadlineAt && current.deadlineAt <= now)
        ) {
          throw new Error("Conflict error. The task is not accepting AI work");
        }
        return {
          patch: {},
          detail: { publicationId: current.publicationId },
          actorKind: "system",
        };
      },
    );
    const event = await this.stages.byOperation(task.id, data.operationKey);
    if (!event) {
      throw new Error("Internal error. Resumed customer work was not recorded");
    }
    return { task, event };
  }

  private async clearAssignment(current: TTask, now: Date) {
    const assignmentRevision = current.assignmentRevision + 1;
    const patch: TTaskPatch = {
      assigneeId: null,
      assigneeKind: null,
      assignmentRevision,
      assignmentExpiresAt: null,
    };
    if ((await this.funnel(current)).kind === "individual-service") {
      return {
        ...patch,
        assignedAgentId: current.assignedAgentId,
        deadlineAt: null,
        nextActionAt: null,
        timer: null,
      };
    }
    if (current.waitingSince && current.waitingRevision && current.timer) {
      const funnel = await this.funnel(current);
      const stage = getStage(funnel.definition, current.stageId);
      if (stage.waiting) {
        const remindersSent =
          current.timer.kind === "reminder"
            ? current.timer.number - 1
            : (stage.waiting?.reminderSeconds.length ?? 0);
        Object.assign(
          patch,
          nextTimer(
            current.id,
            stage,
            current.waitingSince,
            current.waitingRevision,
            assignmentRevision,
            remindersSent,
            now,
          ),
        );
      } else {
        Object.assign(patch, clearWaiting(), { status: "active" });
      }
    }
    return patch;
  }

  releaseAgentAssignment(current: TTask) {
    if (current.assigneeKind !== "ai" || !current.assigneeId) {
      return current;
    }
    return this.change(
      {
        storeId: current.storeId,
        taskId: current.id,
        actorId: current.assigneeId,
        expectedRevision: current.revision,
        operationKey: `release-agent:${current.assignmentRevision}`,
      },
      "assignment-released",
      async (task, now) => ({
        patch: await this.clearAssignment(task, now),
        detail: {},
        actorKind: "system",
      }),
    );
  }

  async queueSystemReply(
    task: TTask,
    input: {
      eventId: string;
    },
  ) {
    const resumesWaiting =
      task.status === "waiting" &&
      (task.expectedEvent === "external-event" ||
        task.expectedEvent === "message");
    if (
      (task.status !== "active" && !resumesWaiting) ||
      task.assigneeKind !== "ai" ||
      !task.assigneeId
    ) {
      return;
    }
    const operationKey = `system-reply:${input.eventId}:${task.stageId}:${task.assignmentRevision}`;
    const previous = await this.stages.byOperation(task.id, operationKey);
    if (previous) {
      return;
    }
    await this.change(
      {
        taskId: task.id,
        storeId: task.storeId,
        actorId: task.customerId,
        operationKey,
        causeId: input.eventId,
        expectedRevision: task.revision,
      },
      "customer-work-resumed",
      async () => ({
        patch: resumesWaiting
          ? { ...clearWaiting(), status: "active" as const }
          : {},
        actorKind: "system",
        detail: {
          publicationId: task.publicationId,
          evidence: {
            kind: "external-event",
            referenceId: input.eventId,
          },
        },
      }),
    );
    const event = await this.stages.byOperation(task.id, operationKey);
    if (!event) {
      throw new Error("Internal error. The system reply was not recorded");
    }
    await this.stages.setPending(event.id, true);
    return event;
  }

  async queueStageEntry(task: TTask, workRequestEventId?: string) {
    const stages = this.stages;
    return this.withTask(
      { storeId: task.storeId, taskId: task.id },
      async (current) => {
        if (
          current.stageId !== task.stageId ||
          current.assignmentRevision !== task.assignmentRevision ||
          current.status === "closed" ||
          current.assigneeKind !== "ai" ||
          !current.assigneeId
        ) {
          return;
        }
        const [state] = await stages.find({
          params: {
            limit: 1,
            filters: {
              and: [
                { column: "taskId", method: "eq", value: current.id },
                { column: "variant", method: "eq", value: "current" },
              ],
            },
          },
        });
        if (!state || state.detail.stageId !== current.stageId) {
          return;
        }
        const visitKey = `stage-entry:${state.id}:${state.revision}`;
        let operationKey = visitKey;
        const firstEntry = await stages.byOperation(current.id, visitKey);
        if (firstEntry) {
          const [lastRetry] = await stages.find({
            params: {
              filters: {
                and: [
                  { column: "taskId", method: "eq", value: current.id },
                  { column: "kind", method: "eq", value: "stage-entry" },
                  {
                    column: "operationKey",
                    method: "like",
                    value: visitKey + ":",
                  },
                ],
              },
              orderBy: { and: [{ column: "revision", method: "desc" }] },
              limit: 1,
            },
          });
          const previous = lastRetry ?? firstEntry;
          if (
            previous.assignmentRevision === current.assignmentRevision ||
            previous.detail.workReplyCompleted
          ) {
            return;
          }
          operationKey = `${visitKey}:${current.assignmentRevision}`;
          workRequestEventId =
            previous.detail.workRequestEventId ?? firstEntry.id;
        }
        const revised = await this.change(
          {
            taskId: current.id,
            storeId: current.storeId,
            expectedRevision: current.revision,
            actorId: current.assigneeId,
            operationKey,
            causeId: state.id,
            causeType: "task-event",
          },
          "stage-entry",
          async () => ({
            patch: {},
            actorKind: "system",
            detail: {
              publicationId: current.publicationId,
              workRequestEventId,
            },
          }),
        );
        const event = await stages.byOperation(current.id, operationKey);
        if (!event) {
          throw new Error("Internal error. The stage entry was not recorded");
        }
        await stages.setPending(event.id, true);
        return { event, task: revised };
      },
    );
  }

  async waitForCustomer(task: TTask, stage: ReturnType<typeof getStage>) {
    if (!stage.waiting || task.status === "closed") return task;
    return this.withTask(
      { storeId: task.storeId, taskId: task.id },
      async (current) => {
        if (
          current.status !== "active" ||
          current.stageId !== stage.id ||
          current.assignmentRevision !== task.assignmentRevision
        )
          return current;
        const now = new Date();
        const revision = current.revision + 1;
        return this.revise(current.id, {
          ...enterStage(
            current.id,
            stage,
            revision,
            current.assignmentRevision,
            now,
          ),
          revision,
          updatedAt: now,
        });
      },
    );
  }

  async acceptConversationInput(task: TTask) {
    if (task.status !== "waiting" || task.expectedEvent !== "message")
      return task;
    return this.revise(task.id, {
      ...clearWaiting(),
      status: "active",
      revision: task.revision + 1,
      updatedAt: new Date(),
    });
  }

  async activity(input: TCustomerTaskActivity) {
    const data = customerTaskActivitySchema.parse(input);
    const task = await this.change(data, data.kind, async (current, now) => {
      if (current.customerId !== data.actorId)
        throw new Error(
          "Forbidden error. The task belongs to another customer",
        );
      if (data.kind === "customer-handoff-requested") {
        const funnel = await this.funnel(current);
        return {
          patch:
            funnel.kind === "individual-service"
              ? {}
              : await this.clearAssignment(current, now),
          detail: { previousStageId: current.stageId },
          actorKind: "human",
        };
      }
      return {
        patch: {},
        detail: { orderId: data.orderId, cartSelection: data.cartSelection },
        actorKind: "human",
      };
    });
    const event = await this.stages.byOperation(task.id, data.operationKey);
    if (!event)
      throw new Error("Internal error. Customer activity could not be found");
    return { task, event };
  }

  async transferCustomer(input: ITransferTaskCustomer) {
    const data = transferTaskCustomerSchema.parse(input);
    return this.change(
      data,
      "customer-transferred",
      async (current) => {
        if (
          current.customerId !== data.previousCustomerId ||
          data.actorId !== data.customerId
        ) {
          throw new Error(
            "Forbidden error. The verified customer does not match the task",
          );
        }
        const opener = await this.openingSubjectId(current);
        await this.participants.setOpenedBy(
          current.id,
          opener === data.customerId ? null : opener,
        );
        return {
          patch: { customerId: data.customerId },
          detail: {},
          actorKind: "human",
        };
      },
      { allowClosed: true },
    );
  }

  async attachOffer(input: IAttachTaskOffer) {
    const data = attachTaskOfferSchema.parse(input);
    return this.change(data, "offer-attached", async (task) => {
      const offer =
        await this.ecommerce.storesToProductsToCrmModuleFunnels.resolveSelection(
          {
            storeId: task.storeId,
            offerId: data.offerId,
          },
        );
      await this.ecommerce.ordersToCrmModuleTasks.repository.attachOffer(
        task.id,
        data.offerId,
      );
      return { patch: {}, detail: offer };
    });
  }

  async attachOrder(input: IAttachTaskOrder) {
    const data = attachTaskOrderSchema.parse(input);
    return this.change(data, "order-attached", async (task) => {
      await this.validateOrder(task.storeId, data.orderId, {
        offerIds: task.offerIds,
      });
      await this.ecommerce.ordersToCrmModuleTasks.repository.attachOrder(
        task.id,
        data.orderId,
      );
      return {
        patch: {},
        detail: { orderId: data.orderId },
      };
    });
  }

  async close(input: ICloseTask) {
    const data = closeTaskSchema.parse(input);
    return this.change(data, "closed", async () => ({
      patch: closeTask("closed-without-result"),
      detail: { reason: data.reason },
    }));
  }

  async applyTimer(input: IApplyTimer) {
    const data = applyTimerSchema.parse(input);
    const owner = this.owner();
    return owner.transaction(async () => {
      const task = await this.requireTask(data, true);
      const key = `timer:${data.timerKey}`;
      const previous = await this.stages.byOperation(task.id, key);
      if (previous) {
        const { operationDigest: previousDigest, ...event } = previous;
        return { task, event, applied: false };
      }

      const now = new Date();
      if (
        !task.timer ||
        task.timer.key !== data.timerKey ||
        !task.nextActionAt ||
        task.nextActionAt > now ||
        task.status !== "waiting"
      ) {
        return { task, event: null, applied: false };
      }
      if (!task.waitingSince || !task.waitingRevision || !task.deadlineAt) {
        throw new Error(
          "Internal error. Waiting task is missing its timer state",
        );
      }

      const funnel = await this.funnel(task);
      if (
        funnel.kind === "individual-service" &&
        (task.assigneeKind !== "ai" ||
          !task.assigneeId ||
          (task.assignmentExpiresAt && task.assignmentExpiresAt <= now))
      ) {
        return { task, event: null, applied: false };
      }
      const stage = getStage(funnel.definition, task.stageId);
      const digest = operationDigest("timer", data);
      let patch: TTaskPatch;
      let kind: TTaskEventKind;
      let detail: ITaskEventDetail = { stageId: task.stageId };
      if (!stage.waiting) {
        const updated = await this.revise(task.id, {
          ...clearWaiting(),
          status: "active",
          revision: task.revision + 1,
          updatedAt: now,
        });
        return { task: updated, event: null, applied: false };
      }
      if (stage.waiting?.deadlineSeconds === undefined) {
        const updated = await this.revise(task.id, {
          deadlineAt: null,
          nextActionAt: null,
          timer: null,
          revision: task.revision + 1,
          updatedAt: now,
        });
        return { task: updated, event: null, applied: false };
      }
      if (
        task.timer.kind === "reminder" &&
        (funnel.kind === "individual-service" || task.deadlineAt > now)
      ) {
        patch = nextTimer(
          task.id,
          stage,
          task.waitingSince,
          task.waitingRevision,
          task.assignmentRevision,
          task.timer.number,
          now,
          true,
        );
        kind = "reminder-due";
        detail = {
          ...detail,
          timerNumber: task.timer.number,
          waitingRevision: task.waitingRevision,
          publicationId: task.publicationId,
        };
      } else {
        if (funnel.kind === "individual-service") {
          throw new Error(
            "Conflict error. The assigned Subject closes overdue service work",
          );
        }
        patch = closeTask("closed-without-result");
        kind = "deadline-reached";
      }

      const updated = await this.revise(task.id, {
        ...patch,
        revision: task.revision + 1,
        updatedAt: now,
      });
      const eventRecord = await this.append(
        updated,
        kind,
        {
          actorKind: "system",
          operationKey: key,
          operationDigest: digest,
        },
        detail,
      );
      const { operationDigest: eventDigest, ...event } = eventRecord;
      return { task: updated, event, applied: true };
    });
  }

  override async create(): Promise<never> {
    throw new Error("Forbidden error. Use open to create a task");
  }

  override async findOrCreate(): Promise<never> {
    throw new Error("Forbidden error. Use open to create a task");
  }

  override async update(): Promise<never> {
    throw new Error("Forbidden error. Use task commands to change a task");
  }

  override async delete(): Promise<never> {
    throw new Error("Forbidden error. Close a task to retain its history");
  }
}
