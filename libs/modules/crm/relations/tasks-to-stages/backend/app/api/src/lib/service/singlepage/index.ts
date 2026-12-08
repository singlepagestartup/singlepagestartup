import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { createService as createOrderFiles } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import { createService as createOrders } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders/backend/app/api/src/lib/bootstrap";
import { createService as createOffers } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createBudgetWallet } from "@sps/crm/relations/tasks-to-stages-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { createService as createRequests } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { createService as createRelatedTasks } from "@sps/crm/relations/tasks-to-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import type {
  ITaskEventDetail,
  ITaskEventReferenceInput,
  ITaskEventReferenceDetail,
  ITaskEventReferenceStore,
  TTaskStageState,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  parseFilterGroups,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import {
  normalizeStageBehavior,
  type IPageInput,
  type TEvidenceKind,
} from "@sps/crm/models/funnel/sdk/model";
import {
  taskEvidenceSchema,
  type TTaskStatus,
} from "@sps/crm/models/task/sdk/model";
import type { IModel } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import type { Repository } from "../../repository";

interface IStageStateTask {
  id: string;
  stageId: string;
  revision: number;
  assignmentRevision: number;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<IModel & Record<string, unknown>> {
  private readonly referenceStores = new Map<
    string,
    ITaskEventReferenceStore
  >();

  private get eventStores(): ITaskEventReferenceStore[] {
    return [
      ...this.referenceStores.values(),
      createOrderFiles(this.appAssembly),
      createOrders(this.appAssembly),
      createOffers(this.appAssembly),
      createBudgetWallet(this.appAssembly),
      createRelatedTasks(this.appAssembly),
      createRequests(this.appAssembly),
    ];
  }

  configureReferences(owner: string, store: ITaskEventReferenceStore) {
    this.referenceStores.set(owner, store);
  }

  async projectReferences<
    Row extends {
      id: string;
      detail: typeof Table.$inferSelect.detail;
      externalCause?: string | null;
    },
  >(rows: Row[]) {
    const ids = rows.map(({ id }) => id);
    const projections = rows.length
      ? await Promise.all(this.eventStores.map((store) => store.read(ids)))
      : [];
    const contexts = new Map(
      (ids.length ? await this.owner().stageContexts(ids) : []).map(
        (context) => [context.id, context],
      ),
    );
    return rows.map(({ externalCause, ...row }) => {
      const context = contexts.get(row.id);
      const publication =
        context &&
        [
          "opened",
          "customer-work-resumed",
          "stage-entry",
          "stage-check",
          "customer-budget-approved",
          "reminder-due",
        ].includes(context.kind)
          ? context.publication
          : undefined;
      const { causeRevision, workRequestRevision, ...storedDetail } =
        row.detail;
      const previousStageId =
        context?.kind === "customer-handoff-requested"
          ? context.key
          : context?.previousStageId;
      let detail: ITaskEventReferenceDetail = {
        ...storedDetail,
        ...(previousStageId && { previousStageId }),
        ...(context?.workRequestEventId && {
          workRequestEventId: context.workRequestEventId,
        }),
        stageId: context?.key,
        ...(publication && { publicationId: publication }),
      };
      let actorId: string | null = null;
      let causeId = context?.causeId ?? externalCause ?? null;
      for (const references of projections) {
        const values = references.get(row.id);
        if (!values) continue;
        actorId = values.actorId ?? actorId;
        if (causeRevision === undefined) {
          causeId = values.causeId ?? causeId;
        }
        const patch = values.detail;
        if (!patch) continue;
        detail = {
          ...detail,
          ...patch,
          ...(patch.cartSelection && {
            cartSelection: { ...detail.cartSelection, ...patch.cartSelection },
          }),
          ...(patch.evidence && {
            evidence: {
              ...(detail.evidence?.kind === patch.evidence.kind &&
                detail.evidence),
              ...patch.evidence,
            },
          }),
        };
      }
      const { evidence, cartSelection, ...facts } = detail;
      const parsed = evidence && taskEvidenceSchema.safeParse(evidence);
      const restored: ITaskEventDetail = facts;
      if (parsed?.success) restored.evidence = parsed.data;
      else if (
        evidence?.kind === "order-created" &&
        evidence.orderId &&
        !evidence.orderTaskId
      )
        restored.evidence = {
          kind: "order-created",
          orderId: evidence.orderId,
        };
      if (
        cartSelection?.proposalId &&
        cartSelection.offerId &&
        cartSelection.currencyId &&
        cartSelection.quoteVersion &&
        cartSelection.amount !== undefined &&
        cartSelection.quantity !== undefined
      ) {
        restored.cartSelection = {
          proposalId: cartSelection.proposalId,
          offerId: cartSelection.offerId,
          currencyId: cartSelection.currencyId,
          quoteVersion: cartSelection.quoteVersion,
          amount: cartSelection.amount,
          quantity: cartSelection.quantity,
        };
      }
      return { ...row, actorId, causeId, detail: restored };
    });
  }

  private async participantFilters(
    props?: FindServiceProps,
  ): Promise<FindServiceProps | undefined | null> {
    const filters = props?.params?.filters;
    if (!filters) return props;
    const groups = parseFilterGroups(filters);
    const actors = groups.and.filter(({ column }) => column === "actorId");
    const alternatives = groups.or.filter(({ column }) => column === "actorId");
    if (!actors.length && !alternatives.length) return props;
    const participants = this.referenceStores.get("participants");
    if (!participants?.eventsForActor) {
      throw new Error(
        "Configuration error. Task event participants are unavailable",
      );
    }
    const and = groups.and.filter(({ column }) => column !== "actorId");
    for (const actor of actors) {
      if (actor.method !== "eq" || typeof actor.value !== "string")
        throw new Error("Validation error. Select a single task event actor");
      const ids = await participants.eventsForActor(actor.value);
      if (!ids.length) return null;
      and.push({ column: "id", method: "inArray", value: ids });
    }
    if (!alternatives.length) {
      return { params: { ...props?.params, filters: { ...filters, and } } };
    }
    const otherAlternatives = filters.or!.filter(
      ({ column }) => column !== "actorId",
    );
    const matches = new Set(
      await participants.eventsForActor(alternatives[0].value),
    );
    if (otherAlternatives.length) {
      const rows = await this.owner().find({
        params: { filters: { and: [], or: otherAlternatives } },
      });
      for (const { id } of rows) matches.add(id);
    }
    if (!matches.size) return null;
    and.push({ column: "id", method: "inArray", value: [...matches] });
    return { params: { ...props?.params, filters: { and } } };
  }

  override async find(props?: FindServiceProps) {
    const query = await this.participantFilters(props);
    if (query === null) return [];
    return this.projectReferences(await this.owner().find(query));
  }

  override async count(props?: FindServiceProps) {
    const query = await this.participantFilters(props);
    return query === null ? 0 : super.count(query);
  }

  override async findById(props: { id: string }) {
    const row: typeof Table.$inferSelect | null =
      await this.owner().findFirstByField("id", props.id);
    return row ? (await this.projectReferences([row]))[0] : null;
  }

  private owner() {
    return this.repository as Repository;
  }

  async byOperation(taskId: string, operationKey: string) {
    const [row] = await this.find({
      params: {
        filters: {
          and: [
            { column: "taskId", method: "eq", value: taskId },
            { column: "operationKey", method: "eq", value: operationKey },
            { column: "variant", method: "eq", value: "history" },
          ],
        },
      },
    });
    return row;
  }

  async stageStates(taskId: string): Promise<Record<string, TTaskStageState>> {
    const rows = await this.owner().stageStates(taskId);
    const states: Record<string, TTaskStageState> = Object.create(null);
    for (const row of rows) {
      if (row.variant !== "history") {
        states[row.key] = row.variant;
      }
    }
    return states;
  }

  async addStages(
    task: IStageStateTask,
    funnelId: string,
    keys: string[],
    required: Set<string> = new Set(),
  ) {
    const stages = await this.owner().funnelStages(funnelId, keys);
    if (stages.length !== keys.length) {
      throw new Error(
        "Consistency error. Funnel stage keys must be unique and linked",
      );
    }
    const rows = stages.map(({ key, id }): typeof Table.$inferInsert => {
      let variant: TTaskStageState = "pending";
      if (key === task.stageId) {
        variant = "current";
      } else if (required.has(key)) {
        variant = "required";
      }
      return {
        taskId: task.id,
        stageId: id,
        variant,
        revision: task.revision,
        assignmentRevision: task.assignmentRevision,
        kind: "stage-state",
        status: "unknown",
        operationKey: key,
        operationDigest: "",
        detail: {},
      };
    });
    await this.owner().addStageStates(rows);
  }

  async retainedStages(
    taskId: string,
    configuredKeys: string[],
    closed: boolean,
  ) {
    const rows = await this.owner().retainedStages(
      taskId,
      configuredKeys,
      closed,
    );
    return rows.map(({ stage }) => ({
      ...stage.configuration,
      ...(stage.configuration.behavior && {
        behavior: normalizeStageBehavior(stage.configuration.behavior),
      }),
      id: stage.key,
      name: stage.name,
      archived: true,
    }));
  }

  async stateForTask(taskId: string, key: string) {
    const row = await this.owner().stateForTask(taskId, key);
    return row && { ...row, detail: { ...row.detail, stageId: key } };
  }

  stageForTask(taskId: string, key: string) {
    return this.owner().stageForTask(taskId, key);
  }

  setStageState(task: IStageStateTask, key: string, variant: TTaskStageState) {
    return this.owner().setStageState(
      task.id,
      key,
      variant,
      task.revision,
      task.assignmentRevision,
    );
  }

  async recordStageVisit(task: IStageStateTask & { status: TTaskStatus }) {
    const stage = await this.stageForTask(task.id, task.stageId);
    await this.owner().insert({
      taskId: task.id,
      stageId: stage.id,
      status: task.status,
      revision: task.revision,
      assignmentRevision: task.assignmentRevision,
      variant: "history",
      kind: "stage-state",
      operationKey: randomUUID(),
      operationDigest: "",
      detail: {},
    });
  }

  setPending(id: string, pending: boolean) {
    return this.owner().setPending(id, pending);
  }

  async linkReplyAction(id: string, actionId: string) {
    const actions = this.referenceStores.get("social-actions");
    const replyAction = actions?.replyAction?.bind(actions);
    const attachReplyAction = actions?.attachReplyAction?.bind(actions);
    if (!replyAction || !attachReplyAction) {
      throw new Error(
        "Configuration error. Task reply actions require a reference store",
      );
    }
    return this.owner().withPendingEvent(id, async () => {
      if (await replyAction(id)) return false;
      await attachReplyAction(id, actionId);
      return true;
    });
  }

  finishPending(
    id: string,
    onFinish: (actionId?: string) => Promise<void>,
    beforeFinish?: (event: IModel) => Promise<boolean>,
  ) {
    return this.owner().finishPending(
      id,
      async () =>
        onFinish(
          await this.referenceStores.get("social-actions")?.replyAction?.(id),
        ),
      beforeFinish &&
        (async (row) => beforeFinish((await this.projectReferences([row]))[0])),
    );
  }

  hasOtherPendingWork(taskId: string, requestId: string, eventId: string) {
    return this.owner().hasOtherPendingWork(taskId, requestId, eventId);
  }

  completeWorkReply(eventId: string) {
    return this.owner().completeWorkReply(eventId);
  }

  hasCompletedWorkReply(taskId: string, requestId: string) {
    return this.owner().hasCompletedWorkReply(taskId, requestId);
  }

  cancelPendingWorkChecks(taskId: string, requestId: string, eventId: string) {
    return this.owner().cancelPendingWorkChecks(taskId, requestId, eventId);
  }

  retryPreparation(id: string, failures: number, delayMs: number) {
    return this.owner().retryPreparation(id, failures, delayMs);
  }

  defer(id: string) {
    return this.owner().defer(id);
  }

  async pendingEvents(limit: number, taskId?: string) {
    return this.projectReferences(
      await this.owner().pendingEvents(limit, taskId),
    );
  }

  async pendingHeads(limit: number, taskId?: string) {
    const events = await this.pendingEvents(limit, taskId);
    return events.map(({ id }) => ({ id }));
  }

  async forMessages(taskId: string | undefined, messageIds: string[]) {
    const eventIds =
      (await this.referenceStores
        .get("social-messages")
        ?.eventsForMessages?.(messageIds)) ?? [];
    return this.projectReferences(
      await this.owner().forMessageEvents(taskId, eventIds),
    );
  }

  async page(taskId: string, input: IPageInput) {
    const page = await this.owner().page(taskId, input);
    return { ...page, items: await this.projectReferences(page.items) };
  }

  visitedStageIds(taskId: string, revision: number) {
    return this.owner().visitedStageIds(taskId, revision);
  }

  async qualifyingEvidence(
    taskId: string,
    fromRevision: number,
    kinds: TEvidenceKind[],
  ) {
    const row = await this.owner().qualifyingEvidence(
      taskId,
      fromRevision,
      kinds,
    );
    return row && (await this.projectReferences([row]))[0];
  }

  append(
    data: typeof Table.$inferInsert &
      ITaskEventReferenceInput & { detail: ITaskEventDetail },
  ) {
    const {
      stageId: stageKey,
      publicationId,
      previousStageId,
      ...detail
    } = data.detail;
    let input: ITaskEventReferenceInput = { ...data, detail };
    const writes: ((eventId: string) => Promise<void>)[] = [];
    for (const store of this.eventStores) {
      const prepared = store.prepare(input);
      input = prepared.data;
      if (prepared.attach) writes.push(prepared.attach);
    }
    if (
      input.actorId ||
      input.detail.assigneeId ||
      input.detail.customerId ||
      input.detail.previousCustomerId ||
      input.detail.budgetPayerWalletId ||
      input.detail.cartSelection?.proposalId ||
      input.detail.messageId ||
      input.detail.replyActionId ||
      (input.causeType === "request" && input.causeId) ||
      (input.evidenceReference &&
        input.detail.evidence?.kind === "model-result" &&
        input.detail.evidence.resultId)
    ) {
      throw new Error(
        "Configuration error. Task event references require their owning module",
      );
    }
    const {
      actorId,
      causeId,
      causeType,
      causeExecutionId,
      evidenceReference,
      ...fields
    } = data;
    return this.owner().transaction(async () => {
      const { workRequestEventId, ...storedDetail } = input.detail;
      let workRequestRevision: number | undefined;
      if (workRequestEventId && data.kind !== "customer-work-resumed") {
        workRequestRevision = await this.owner().eventRevision(
          data.taskId,
          workRequestEventId,
          data.revision,
        );
      }
      let causeRevision: number | undefined;
      let storedExternalCause = input.causeId ?? null;
      if (input.causeType === "task-event" && input.causeId) {
        storedExternalCause = null;
        if (
          data.kind !== "stage-entry" &&
          data.kind !== "customer-work-resumed"
        ) {
          causeRevision = await this.owner().eventRevision(
            data.taskId,
            input.causeId,
            data.revision,
          );
        }
      }
      const row = await this.owner().insert({
        ...fields,
        externalCause: storedExternalCause,
        detail: {
          ...storedDetail,
          ...(causeRevision !== undefined && { causeRevision }),
          ...(workRequestRevision !== undefined && { workRequestRevision }),
        },
      });
      for (const attach of writes) await attach(row.id);
      const { externalCause, ...event } = row;
      return {
        ...event,
        actorId: actorId ?? null,
        causeId: causeId ?? null,
        detail: data.detail,
      };
    });
  }

  override async create(): Promise<never> {
    throw new Error(
      "Forbidden error. Task history is written by task commands",
    );
  }

  override async findOrCreate(): Promise<never> {
    throw new Error(
      "Forbidden error. Task history is written by task commands",
    );
  }

  override async update(): Promise<never> {
    throw new Error("Forbidden error. Task history is immutable");
  }

  override async delete(): Promise<never> {
    throw new Error("Forbidden error. Task history is immutable");
  }
}
