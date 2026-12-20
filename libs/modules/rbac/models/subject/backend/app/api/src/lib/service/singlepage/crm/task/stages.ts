import type { IModel } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import "reflect-metadata";

import { createService as createExecutionMessages } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/bootstrap";
import { createService as createMessages } from "@sps/social/models/message/backend/app/api/src/lib/bootstrap";
import {
  orderPaymentMessageKey,
  readOrderPaymentNotice,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { createService as createRequests } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import type {
  ITaskEventDetail,
  ITaskEventReferenceInput,
  ITaskEventReferenceDetail,
  ITaskEventReferenceStore,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";

import { injectFromBase, injectable } from "inversify";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import {
  type IPageInput,
  type TEvidenceKind,
} from "@sps/crm/models/funnel/sdk/model";
import { taskEvidenceSchema } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import { Service as StageState } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/service";
import { createService as createStageState } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/bootstrap";
import type { IAppAssembly } from "@sps/shared-backend-api";

export function createTaskEvents(assembly: IAppAssembly, Events = Service) {
  const state = createStageState(assembly);
  const events = new Events(state.repository).withAppAssembly(assembly);
  state.configureEvents(events);
  return events;
}

@injectable()
@injectFromBase()
export class Service extends StageState {
  private readonly referenceStores = new Map<
    string,
    ITaskEventReferenceStore
  >();

  private get eventStores(): ITaskEventReferenceStore[] {
    return [...this.referenceStores.values(), createRequests(this.appAssembly)];
  }

  configureReferences(owner: string, store: ITaskEventReferenceStore) {
    this.referenceStores.set(owner, store);
  }

  async projectReferences<
    Row extends {
      id: string;
      detail: typeof Table.$inferSelect.detail;
      externalCause?: string | null;
      kind?: string;
    },
  >(rows: Row[]) {
    const ids = rows.map(({ id }) => id);
    const projections = rows.length
      ? await Promise.all(this.eventStores.map((store) => store.read(ids)))
      : [];
    const paymentKeys = rows.flatMap((row) =>
      row.kind === "customer-work-resumed" &&
      row.detail.evidence?.kind === "external-event" &&
      row.externalCause
        ? [orderPaymentMessageKey(row.externalCause)]
        : [],
    );
    const notices = paymentKeys.length
      ? await this.appAssembly.getOrCreate(createMessages).find({
          params: {
            filters: {
              and: [
                {
                  column: "workReplyKey",
                  method: "inArray",
                  value: paymentKeys,
                },
              ],
            },
          },
        })
      : [];
    const paymentMessages = new Map(
      notices.flatMap((message) => {
        const notice = readOrderPaymentNotice(message);
        return notice ? [[notice.eventId, message.id] as const] : [];
      }),
    );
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
          "reminder-due",
        ].includes(context.kind)
          ? context.publication
          : undefined;
      const { causeRevision, ...storedDetail } = row.detail;
      const previousStageId =
        context?.kind === "customer-handoff-requested"
          ? context.key
          : context?.previousStageId;
      let detail: ITaskEventReferenceDetail = {
        ...storedDetail,
        ...(previousStageId && { previousStageId }),
        stageId: context?.key,
        ...(publication && { publicationId: publication }),
      };
      let causeId = context?.causeId ?? externalCause ?? null;
      for (const references of projections) {
        const values = references.get(row.id);
        if (!values) continue;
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
      if (row.kind === "customer-work-resumed" && externalCause) {
        const noticeId = paymentMessages.get(externalCause);
        if (noticeId) detail.messageId = noticeId;
      }
      const { evidence, cartSelection, ...facts } = detail;
      const restored: ITaskEventDetail = facts;
      if (evidence?.kind === "message") {
        restored.evidence = { kind: "message" };
      } else if (evidence?.kind === "order-created") {
        restored.evidence = { kind: "order-created" };
      } else if (evidence) {
        const parsed = taskEvidenceSchema.safeParse(evidence);
        if (parsed.success) {
          restored.evidence = parsed.data;
        }
      }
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
      return {
        ...row,
        causeId,
        detail: restored,
      };
    });
  }

  override async find(props?: FindServiceProps) {
    return this.projectReferences(await this.owner().find(props));
  }

  override async count(props?: FindServiceProps) {
    return this.owner().count(props);
  }

  override async findById(props: { id: string }) {
    const row: typeof Table.$inferSelect | null =
      await this.owner().findFirstByField("id", props.id);
    return row ? (await this.projectReferences([row]))[0] : null;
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

  async linkReplyAction(id: string, actionId: string) {
    const actions = this.referenceStores.get("social-actions");
    const replyAction = actions?.replyAction?.bind(actions);
    const attachReplyAction = actions?.attachReplyAction?.bind(actions);
    if (!replyAction || !attachReplyAction) {
      throw new Error(
        "Configuration error. Task reply actions require a reference store",
      );
    }
    const attach = async () => {
      if (await replyAction(id)) return false;
      await attachReplyAction(id, actionId);
      return true;
    };
    return this.owner().withPendingEvent(id, attach);
  }

  async finishPending(
    id: string,
    onFinish: (actionId?: string) => Promise<void>,
    beforeFinish?: (event: IModel) => Promise<boolean>,
  ) {
    const finish = async () => {
      const actionId = await this.referenceStores
        .get("social-actions")
        ?.replyAction?.(id);
      await onFinish(actionId);
    };
    return this.owner().finishPending(
      id,
      finish,
      beforeFinish &&
        (async (row) => beforeFinish((await this.projectReferences([row]))[0])),
    );
  }

  async hasOtherPendingWork(
    taskId: string,
    requestId: string,
    eventId: string,
  ) {
    return this.owner().hasOtherPendingWork(taskId, requestId, eventId);
  }

  completeWorkReply(eventId: string) {
    return this.owner().completeWorkReply(eventId);
  }

  async hasCompletedWorkReply(taskId: string, requestId: string) {
    const messages = this.appAssembly.getOrCreate(createExecutionMessages);
    if (await messages.repository.hasPublishedOutput(requestId, taskId)) {
      return true;
    }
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

  hasEarlierStageWork(taskId: string, revision: number) {
    return this.owner().hasEarlierStageWork(taskId, revision);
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
    if (data.kind === "customer-message" || data.kind === "staff-message") {
      throw new Error(
        "Validation error. Chat messages belong to the conversation",
      );
    }
    const {
      stageId: stageKey,
      publicationId,
      previousStageId,
      ...detail
    } = data.detail;
    const { causeId, causeType, evidenceReference, ...fields } = data;
    let input: ITaskEventReferenceInput = { ...data, causeId, detail };
    if (input.detail.evidence?.kind === "message") {
      input = {
        ...input,
        detail: { ...detail, evidence: { kind: "message" } },
      };
    }
    const writes: ((eventId: string) => Promise<void>)[] = [];
    for (const store of this.eventStores) {
      const prepared = store.prepare(input);
      input = prepared.data;
      if (prepared.attach) writes.push(prepared.attach);
    }
    if (
      input.detail.cartSelection?.proposalId ||
      input.detail.messageId ||
      input.detail.replyActionId ||
      (input.causeType === "request" && input.causeId) ||
      (input.detail.evidence?.kind === "model-result" &&
        input.detail.evidence.fileId)
    ) {
      throw new Error(
        "Configuration error. Task event references require their owning module",
      );
    }
    return this.owner().transaction(async () => {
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
      const row = await this.owner().appendHistory({
        ...fields,
        externalCause: storedExternalCause,
        detail: {
          ...input.detail,
          ...(causeRevision !== undefined && { causeRevision }),
        },
      });
      for (const attach of writes) await attach(row.id);
      const { externalCause, ...event } = row;
      return {
        ...event,
        causeId: causeId ?? null,
        detail: data.detail,
      };
    });
  }
}
