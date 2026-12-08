import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, parseFilterGroups } from "@sps/shared-backend-api";
import { createModules } from "@sps/crm/backend/app/api/src/lib/modules";
import { Table } from "@sps/crm/models/task/backend/repository/database";
import {
  customerPaysForWork,
  employeeTrainingStageFunding,
  stageWorkFunding,
  stageCompletionCondition,
  type TActorKind,
  type IFunnelDefinition,
} from "@sps/crm/models/funnel/sdk/model";
import type {
  ITaskEventDetail,
  TTaskEventKind,
} from "@sps/crm/relations/tasks-to-stages/sdk/model";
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
} from "@sps/crm/models/task/sdk/model";
import { createModule } from "../module";
import type { Repository } from "../../repository";
import {
  assertAssignment,
  assertEvidence,
  assertOpen,
  clearWaiting,
  closeTask,
  enterStage,
  getStage,
  nextTimer,
  operationDigest,
  stageDeadlineSeconds,
  trainEmployeeStage,
} from "./utils";

type TTask = { [K in keyof IModel]: IModel[K] };
type TRawTask = typeof Table.$inferSelect;
type TTaskPatch = Partial<TTask>;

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
  causeExecutionId?: string;
  evidenceReference?: string;
}

interface IAudit {
  operationKey: string;
  operationDigest: string;
  actorId?: string;
  actorKind?: TActorKind;
  causeId?: string;
  causeType?: "task-event" | "request";
  causeExecutionId?: string;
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
    return this.appAssembly.getOrCreate(createModule);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  private owner() {
    return this.repository as Repository;
  }

  private participantStore?: ITaskParticipantStore;

  private onOrderTaskCompleted?: (task: TTask) => Promise<void>;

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
      this.module.funnel.taskScopes({ taskIds: ids, primaryOnly: true }),
      this.participants.getForTasks(ids),
      this.owner().commerce(ids),
    ]);
    const scopesById = new Map(scopes.map((scope) => [scope.taskId, scope]));
    const primaryById = new Map<string, ITaskEventDetail>();
    for (const entry of await this.module.tasksToStages.projectReferences(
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
      const scopes = await this.module.funnel.taskScopes({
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
      const rows = await this.owner().byCommerce(column, [value]);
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
    const { customerId, assigneeId, ...fields } = patch;
    if (customerId !== undefined) {
      await this.participants.setCustomer(id, customerId);
    }
    if (assigneeId !== undefined) {
      await this.participants.setAssignee(id, assigneeId);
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
      await this.module.funnel.lock(task.storeId, task.funnelId, "share");
      const locked = await owner.scoped(scope, true);
      const [current] = await this.project(locked ? [locked] : []);
      task = current;
    }
    if (!task) {
      throw new Error("Not Found error. Task does not exist in this store");
    }
    return task;
  }

  async get(input: ITaskScope) {
    return this.requireTask(taskScopeSchema.parse(input));
  }

  async attachFunnel(input: IAttachTaskFunnel) {
    const data = attachTaskFunnelSchema.parse(input);
    return this.withTask(data, (task) =>
      this.module.funnel.linkTask(data.funnelId, task.id),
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
    return this.module.funnel.current(task.storeId, task.funnelId);
  }

  async getFunnel(input: ITaskScope) {
    const task = await this.get(input);
    const funnel = await this.funnel(task);
    const retained = await this.module.tasksToStages.retainedStages(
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

  private async readWork(input: IGetTaskWork, lock = false) {
    const data = getTaskWorkSchema.parse(input);
    const task = await this.requireTask(data, lock);
    const entry = data.eventId
      ? await this.module.tasksToStages.findById({ id: data.eventId })
      : undefined;
    if (entry && entry.taskId !== task.id) {
      throw new Error(
        "Conflict error. The work event belongs to a different task",
      );
    }
    const now = new Date();
    const funnel = await this.funnel(task);
    const employeeTraining = isStoreEmployeeTraining(task.openingKey);
    const stage = employeeTraining
      ? {
          ...trainEmployeeStage(task.stageId),
          workFunding: employeeTrainingStageFunding(
            funnel.definition,
            task.customerId,
          )?.workFunding,
        }
      : getStage(funnel.definition, task.stageId);
    if (task.status !== "active") {
      const currentWorkDecision =
        task.status === "waiting" &&
        !data.eventId &&
        funnel.definition.progression === "linear" &&
        !employeeTraining &&
        !stage.behavior;
      const pendingEvent =
        entry?.pending &&
        ["stage-entry", "customer-message", "staff-message"].includes(
          entry.kind,
        ) &&
        entry.detail.stageId === task.stageId &&
        entry.assignmentRevision === task.assignmentRevision;
      if (
        (!currentWorkDecision && !pendingEvent) ||
        (task.deadlineAt &&
          task.deadlineAt <= now &&
          stageDeadlineSeconds(stage, funnel.definition.progression) !==
            undefined)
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
    const stageStates = await this.module.tasksToStages.stageStates(task.id);
    if (!employeeTraining && stageStates[task.stageId] !== "current") {
      throw new Error(
        "Conflict error. Task stage has changed. Reload the task",
      );
    }
    return {
      task,
      stage,
      stageStates,
      event: entry,
      eventActorId: entry?.actorId ?? undefined,
      progression: employeeTraining ? undefined : funnel.definition.progression,
      funding: stageWorkFunding(funnel.definition, stage),
      taskFunding: funnel.definition.workFunding,
      maintenanceSourceId: employeeTraining
        ? undefined
        : funnel.definition.maintenanceSourceId,
    };
  }

  async list(input: IListTasks, allowedTaskIds?: ReadonlySet<string>) {
    const data = listTasksSchema.parse(input);
    const scopes = await this.module.funnel.taskScopes({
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
    let searchIds: string[] = [];
    if (data.search) {
      const needle = data.search.toLowerCase();
      const [people, commerce] = await Promise.all([
        this.participants.getForTasks(ids),
        this.owner().commerce(ids),
      ]);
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
    return this.module.tasksToStages.page(task.id, data);
  }

  async listDue(input: IListDueTasks) {
    const { storeId, limit = 50 } = listDueTasksSchema.parse(input);
    const scopes = await this.module.funnel.taskScopes({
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
    await this.owner().lockOrder(storeId, orderId);
    const ecommerce = this.modules.ecommerce;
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
    const states = this.module.tasksToStages;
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

      await this.module.funnel.lock(data.storeId, data.funnelId, "share");
      const funnel = await this.module.funnel.current(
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
        ReturnType<typeof this.module.funnel.resolveSelection>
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
          (funnel.definition.workFunding?.payer !== "store-owner" &&
            !employeeTrainingStageFunding(
              funnel.definition,
              data.customerId,
            )) ||
          funnel.definition.maintenanceSourceId
        ) {
          throw new Error(
            "Validation error. Employee training requires a store budget",
          );
        }
      } else {
        selection = await this.module.funnel.resolveSelection(data);
        this.module.funnel.assertApplicable(funnel.bindings, {
          ...selection,
          formId: data.formId,
          storeId: data.storeId,
        });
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
          funnel.definition.progression,
        ),
        openingDigest: digest,
        openingKey: data.operationKey,
      });
      await this.module.funnel.linkTask(funnel.id, row.id);
      await this.participants.setCustomer(row.id, data.customerId);
      if (selection.offerId) {
        await this.module.tasksToEcommerceModuleStoresToProducts.create({
          data: {
            taskId: row.id,
            offerId: selection.offerId,
            variant: "opening",
          },
        });
      }
      if (data.orderId) {
        await this.module.tasksToEcommerceModuleOrders.create({
          data: { taskId: row.id, orderId: data.orderId, variant: "opening" },
        });
      }
      const [task] = await this.project([row]);
      const activeStages = employeeTraining
        ? [stage]
        : funnel.definition.stages.filter((entry) => !entry.archived);
      const stageKeys = activeStages.map((entry) => entry.id);
      await this.module.tasksToStages.addStages(task, funnel.id, stageKeys);
      await this.append(
        task,
        "opened",
        {
          actorId: data.actorId,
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
    action: (task: TTask, now: Date) => Promise<IAction>,
    options?: { allowClosed?: boolean },
  ) {
    const { causeExecutionId, ...command } = data;
    const digest = operationDigest(kind, command);
    const owner = this.owner();
    return owner.transaction(async () => {
      const task = await this.requireTask(data, true);
      const previous = await this.module.tasksToStages.byOperation(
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
      const { patch, detail, actorKind } = await action(task, now);
      const revised = await this.revise(task.id, {
        ...patch,
        revision: task.revision + 1,
        updatedAt: now,
      });
      await this.append(
        revised,
        kind,
        {
          actorId: data.actorId,
          actorKind,
          causeId: data.causeId,
          causeType: data.causeType,
          causeExecutionId,
          evidenceReference: data.evidenceReference,
          operationKey: data.operationKey,
          operationDigest: digest,
        },
        { stageId: revised.stageId, ...detail },
      );
      if (revised.orderId && patch.outcome === "completed") {
        await this.onOrderTaskCompleted?.(revised);
      }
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
      const assignmentRevision = task.assignmentRevision + 1;
      const assignmentExpiresAt = data.assignmentExpiresAt
        ? new Date(data.assignmentExpiresAt)
        : null;
      if (assignmentExpiresAt && assignmentExpiresAt <= now) {
        throw new Error(
          "Validation error. Assignment expiry must be in the future",
        );
      }

      const patch: TTaskPatch = {
        assigneeId: data.assigneeId,
        assigneeKind: data.assigneeKind,
        assignmentRevision,
        assignmentExpiresAt,
      };
      if (task.waitingSince && task.waitingRevision && task.timer) {
        const funnel = await this.funnel(task);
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
              funnel.definition.progression,
            ),
          );
        } else {
          Object.assign(patch, clearWaiting(), { status: "active" });
        }
      }

      return {
        patch,
        detail: {
          assigneeId: data.assigneeId,
          assignmentRevision,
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
    const progress = this.module.tasksToStages;
    const states = await progress.stageStates(task.id);
    if (states[task.stageId] !== "current") {
      throw new Error(
        "Conflict error. The selected stage is no longer current",
      );
    }
    const stages = definition.stages.filter((entry) => !entry.archived);
    if (definition.progression === "linear") {
      return stages.find(
        (entry) =>
          states[entry.id] === "pending" || states[entry.id] === "required",
      )?.id;
    }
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

  private async assertOrderCreatedEvidence(
    task: TTask,
    evidence: TTaskEvidence,
  ) {
    if (evidence.kind !== "order-created") {
      return;
    }
    const { orderTaskId, orderId } = evidence;
    const [funnel, orderTask, order, consultation] = await Promise.all([
      this.funnel(task),
      this.findById({ id: orderTaskId }),
      this.modules.ecommerce.order.findById({ id: orderId }),
      this.owner().consultationForOrderTask(orderTaskId, task.id),
    ]);
    if (
      funnel.kind !== "consultation" ||
      task.orderId ||
      !order ||
      !orderTask ||
      orderTask.orderId !== orderId ||
      orderTask.storeId !== task.storeId ||
      orderTask.customerId !== task.customerId
    ) {
      throw new Error(
        "Forbidden error. The order does not belong to this consultation",
      );
    }
    const opened = await this.module.tasksToStages.byOperation(
      orderTask.id,
      orderTask.openingKey,
    );
    if (
      opened?.kind !== "opened" ||
      (!consultation && opened.causeId !== task.id) ||
      opened.detail.orderId !== orderId
    ) {
      throw new Error(
        "Forbidden error. The order does not belong to this consultation",
      );
    }
  }

  async transition(input: ITransitionTask, causeExecutionId?: string) {
    const data = { ...transitionTaskSchema.parse(input), causeExecutionId };
    return this.change(data, "transitioned", async (task, now) => {
      const { definition } = await this.funnel(task);
      const stage = getStage(definition, task.stageId);
      if (
        task.deadlineAt &&
        task.deadlineAt <= now &&
        stageDeadlineSeconds(stage, definition.progression) !== undefined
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
      await this.assertOrderCreatedEvidence(task, data.evidence);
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
        definition.progression === "linear" &&
        data.evidence.kind === "model-result"
      ) {
        const checkId = z.uuid().safeParse(data.causeId).data;
        const check =
          checkId &&
          (await this.module.tasksToStages.findById({ id: checkId }));
        if (
          !check ||
          check.kind !== "stage-check" ||
          !check.pending ||
          check.taskId !== task.id ||
          check.detail.stageId !== stage.id ||
          check.detail.publicationId !== task.publicationId ||
          check.assignmentRevision !== task.assignmentRevision ||
          check.detail.assigneeId !== data.actorId
        ) {
          throw new Error(
            "Forbidden error. A linear transition requires the current message's stage check",
          );
        }
      }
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
          definition.progression,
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
          evidence: data.evidence,
        },
        actorKind: data.actorKind,
      };
    });
  }

  async applyStageDecision(input: IApplyTaskStageDecision) {
    const data = applyTaskStageDecisionSchema.parse(input);
    return this.withTask(data, async (task) => {
      if (
        task.status === "closed" ||
        task.stageId !== data.stageId ||
        task.revision !== data.expectedRevision ||
        task.assigneeId !== data.assigneeId ||
        task.assignmentRevision !== data.expectedAssignmentRevision
      ) {
        return { task, applied: false };
      }

      const { definition } = await this.funnel(task);
      if (definition.progression !== "linear") {
        throw new Error(
          "Conflict error. Stage decisions require a linear funnel",
        );
      }
      const stage = getStage(definition, task.stageId);
      const now = new Date();
      const overdue =
        task.deadlineAt &&
        task.deadlineAt <= now &&
        stageDeadlineSeconds(stage, definition.progression) !== undefined;
      if (
        (data.decision === "deadline" && !overdue) ||
        (data.decision === "advance" && overdue)
      ) {
        return { task, applied: false };
      }

      const progress = this.module.tasksToStages;

      const advances = data.decision === "advance";
      let destination: string | undefined;
      if (advances) {
        if (!stageCompletionCondition(stage) || !data.assigneeId) {
          throw new Error(
            "Forbidden error. This stage cannot advance by a work decision",
          );
        }
        assertAssignment(
          task,
          data.assigneeId,
          data.expectedAssignmentRevision,
          now,
        );
        destination = await this.nextStage(task, definition);
      } else {
        const current = await progress.stateForTask(task.id, stage.id);
        if (current?.variant !== "current") {
          throw new Error(
            "Conflict error. The selected stage is no longer current",
          );
        }
        if (data.decision === "deadline" && task.orderId) {
          await this.modules.ecommerce.order.cancelUnfulfilledAtDeadline(
            task.orderId,
            task.id,
          );
        }
      }

      const revision = task.revision + 1;
      const patch = destination
        ? enterStage(
            task.id,
            getStage(definition, destination),
            revision,
            task.assignmentRevision,
            now,
            definition.progression,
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
      if (updated.orderId && updated.outcome === "completed") {
        await this.onOrderTaskCompleted?.(updated);
      }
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
      await this.assertOrderCreatedEvidence(task, data.evidence);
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
        detail: { evidence: data.evidence },
        actorKind: data.actorKind,
      };
    });
  }

  async resumeCustomerWork(input: IResumeCustomerWork) {
    const data = resumeCustomerWorkSchema.parse(input);
    const task = await this.change(
      { ...data, causeType: "task-event" },
      "customer-work-resumed",
      async (current, now) => {
        assertAssignment(
          current,
          data.assigneeId,
          data.expectedAssignmentRevision,
          now,
        );
        if (
          current.status !== "active" ||
          current.assigneeKind !== "ai" ||
          (current.deadlineAt && current.deadlineAt <= now)
        ) {
          throw new Error("Conflict error. The task is not accepting AI work");
        }
        const source = await this.module.tasksToStages.findById({
          id: data.causeId,
        });
        if (
          source?.taskId !== current.id ||
          source.kind !== "customer-message" ||
          !source.detail.messageId
        ) {
          throw new Error(
            "Not Found error. The original customer message is unavailable",
          );
        }
        return {
          patch: {},
          detail: {
            messageId: source.detail.messageId,
            sourceRevision: source.revision,
            workRequestEventId: source.id,
            assigneeId: data.assigneeId,
            assignmentRevision: current.assignmentRevision,
            publicationId: current.publicationId,
          },
          actorKind: data.actorKind ?? "manager",
        };
      },
    );
    const event = await this.module.tasksToStages.byOperation(
      task.id,
      data.operationKey,
    );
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
            funnel.definition.progression,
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
        detail: { assigneeId: current.assigneeId ?? undefined },
        actorKind: "system",
      }),
    );
  }

  async queuePaidOrderReply(
    task: TTask,
    input: {
      eventId: string;
      orderId: string;
      paymentId: string;
      messageId: string;
    },
  ) {
    const resumesWaiting =
      task.status === "waiting" &&
      (task.expectedEvent === "payment" || task.expectedEvent === "message");
    if (
      task.orderId !== input.orderId ||
      (task.status !== "active" && !resumesWaiting) ||
      task.assigneeKind !== "ai" ||
      !task.assigneeId
    ) {
      return;
    }
    const operationKey = `paid-order-reply:${input.eventId}:${task.stageId}:${task.assignmentRevision}`;
    const previous = await this.module.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    if (previous) {
      return;
    }
    await this.change(
      {
        taskId: task.id,
        storeId: task.storeId,
        actorId: task.customerId,
        operationKey,
        evidenceReference: "order-payment",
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
          assigneeId: task.assigneeId!,
          messageId: input.messageId,
          publicationId: task.publicationId,
          evidence: {
            kind: "payment",
            orderId: input.orderId,
            paymentId: input.paymentId,
          },
        },
      }),
    );
    const event = await this.module.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    if (!event) {
      throw new Error("Internal error. The paid order reply was not recorded");
    }
    await this.module.tasksToStages.setPending(event.id, true);
    return event;
  }

  async queueStageEntry(task: TTask, workRequestEventId?: string) {
    const stages = this.module.tasksToStages;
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
        const operationKey = `stage-entry:${state.id}:${state.revision}`;
        if (await stages.byOperation(current.id, operationKey)) {
          return;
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
              assigneeId: current.assigneeId!,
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

  async queueStageCheck(
    task: TTask,
    actorId: string,
    messageId: string,
    workRequestEventId?: string,
  ) {
    if (
      task.status !== "active" ||
      task.assigneeKind !== "ai" ||
      !task.assigneeId ||
      isStoreEmployeeTraining(task.openingKey)
    ) {
      return;
    }
    const funnel = await this.funnel(task);
    const stage = getStage(funnel.definition, task.stageId);
    if (
      funnel.definition.progression !== "linear" ||
      !stageCompletionCondition(stage) ||
      !stageWorkFunding(funnel.definition, stage)
    ) {
      return;
    }
    const operationKey = `stage-check:${messageId}`;
    const previous = await this.module.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    if (previous) {
      return previous;
    }
    await this.change(
      {
        taskId: task.id,
        storeId: task.storeId,
        expectedRevision: task.revision,
        operationKey,
        actorId,
        causeId: messageId,
      },
      "stage-check",
      async () => ({
        patch: {},
        actorKind: "system",
        detail: {
          messageId,
          workRequestEventId,
          publicationId: task.publicationId,
          assigneeId: task.assigneeId!,
        },
      }),
    );
    const event = await this.module.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    if (!event) {
      throw new Error("Internal error. The stage check was not recorded");
    }
    await this.module.tasksToStages.setPending(event.id, true);
    return event;
  }

  async activity(input: TCustomerTaskActivity) {
    const data = customerTaskActivitySchema.parse(input);
    const task = await this.change(data, data.kind, async (current, now) => {
      if (
        data.kind !== "staff-message" &&
        current.customerId !== data.actorId
      ) {
        throw new Error(
          "Forbidden error. The task belongs to another customer",
        );
      }
      if (current.deadlineAt && current.deadlineAt <= now) {
        const { definition } = await this.funnel(current);
        const stage = getStage(definition, current.stageId);
        if (stageDeadlineSeconds(stage, definition.progression) !== undefined) {
          throw new Error("Conflict error. The task deadline has passed");
        }
      }

      if (data.kind === "customer-budget-approved") {
        const funnel = await this.funnel(current);
        const stage = getStage(funnel.definition, current.stageId);
        const funding = stageWorkFunding(funnel.definition, stage);
        if (!customerPaysForWork(funding)) {
          throw new Error(
            "Forbidden error. The customer does not fund this task",
          );
        }
        return {
          patch: {},
          detail: {
            publicationId: current.publicationId,
            customerId: current.customerId,
            budgetPriceKey: data.priceKey,
            budgetRates: data.rates,
            ...(data.bankTerms && {
              budgetPayerWalletId: data.bankTerms.payerWalletId,
              bankTermsKey: data.bankTerms.key,
            }),
            approvedMaximum: data.approvedMaximum,
          },
          actorKind: "human",
        };
      }
      if (data.kind === "customer-service-selected") {
        const funnel = await this.funnel(current);
        if (funnel.kind !== "consultation" || current.orderId) {
          throw new Error(
            "Forbidden error. Service selection requires a consultation",
          );
        }
        const selection = await this.module.funnel.resolveSelection({
          storeId: current.storeId,
          productId: data.productId,
          offerId: data.offerId,
        });
        return {
          patch: {},
          detail: selection,
          actorKind: "human",
        };
      }
      if (data.kind === "customer-handoff-requested") {
        return {
          patch: await this.clearAssignment(current, now),
          detail: { previousStageId: current.stageId },
          actorKind: "human",
        };
      }
      if (data.kind === "customer-cart-approved") {
        const funnel = await this.funnel(current);
        const stage = getStage(funnel.definition, current.stageId);
        if (!stage.cartOfferIds?.includes(data.cartSelection.offerId)) {
          throw new Error(
            "Forbidden error. The offer is unavailable for this stage",
          );
        }
        return {
          patch: {},
          detail: { orderId: data.orderId, cartSelection: data.cartSelection },
          actorKind: "human",
        };
      }
      const patch: TTaskPatch = {};
      if (
        data.kind === "customer-message" &&
        current.status === "waiting" &&
        current.expectedEvent === "message"
      ) {
        Object.assign(patch, clearWaiting(), { status: "active" });
      }
      return {
        patch,
        detail: {
          messageId: data.messageId,
          coverAttachmentRole: data.coverAttachmentRole,
          evidence: { kind: "message", messageId: data.messageId },
          assigneeId: current.assigneeId ?? undefined,
          assignmentRevision: current.assignmentRevision,
        },
        actorKind: "human",
      };
    });
    const event = await this.module.tasksToStages.byOperation(
      task.id,
      data.operationKey,
    );
    if (!event) {
      throw new Error("Internal error. Customer activity could not be found");
    }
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
        return {
          patch: { customerId: data.customerId },
          detail: {
            previousCustomerId: data.previousCustomerId,
            customerId: data.customerId,
          },
          actorKind: "human",
        };
      },
      { allowClosed: true },
    );
  }

  async attachOffer(input: IAttachTaskOffer) {
    const data = attachTaskOfferSchema.parse(input);
    return this.change(data, "offer-attached", async (task) => {
      const offer = await this.module.funnel.resolveSelection({
        storeId: task.storeId,
        offerId: data.offerId,
      });
      await this.owner().attachOffer(task.id, data.offerId);
      return { patch: {}, detail: offer };
    });
  }

  async attachOrder(input: IAttachTaskOrder) {
    const data = attachTaskOrderSchema.parse(input);
    return this.change(data, "order-attached", async (task) => {
      await this.validateOrder(task.storeId, data.orderId, {
        offerIds: task.offerIds,
      });
      await this.owner().attachOrder(task.id, data.orderId);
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
      const previous = await this.module.tasksToStages.byOperation(
        task.id,
        key,
      );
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
      if (
        stageDeadlineSeconds(stage, funnel.definition.progression) === undefined
      ) {
        const updated = await this.revise(task.id, {
          deadlineAt: null,
          nextActionAt: null,
          timer: null,
          revision: task.revision + 1,
          updatedAt: now,
        });
        return { task: updated, event: null, applied: false };
      }
      if (task.timer.kind === "reminder" && task.deadlineAt > now) {
        patch = nextTimer(
          task.id,
          stage,
          task.waitingSince,
          task.waitingRevision,
          task.assignmentRevision,
          task.timer.number,
          now,
          funnel.definition.progression,
        );
        kind = "reminder-due";
        detail = {
          ...detail,
          timerNumber: task.timer.number,
          waitingRevision: task.waitingRevision,
          customerId: task.customerId,
          publicationId: task.publicationId,
        };
      } else {
        if (
          funnel.definition.progression === "linear" &&
          stageCompletionCondition(stage)
        ) {
          const result = await this.applyStageDecision({
            ...data,
            stageId: task.stageId,
            expectedRevision: task.revision,
            assigneeId: task.assigneeId,
            expectedAssignmentRevision: task.assignmentRevision,
            decision: "deadline",
          });
          return { ...result, event: null };
        }
        patch = closeTask("closed-without-result");
        if (task.orderId) {
          await this.modules.ecommerce.order.cancelUnfulfilledAtDeadline(
            task.orderId,
            task.id,
          );
        }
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
