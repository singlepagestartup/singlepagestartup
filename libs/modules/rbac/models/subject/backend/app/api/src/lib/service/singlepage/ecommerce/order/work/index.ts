import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { randomUUID } from "node:crypto";
import type { ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IFunnelStage } from "@sps/crm/models/stage/sdk/model";
import {
  isMeteredPaymentMode,
  deliveredOrderWorkFile,
  isReleasedOrderFile,
  orderStatusLabel,
} from "@sps/ecommerce/models/order/sdk/model";
import { isSupportedAiChatAttachment } from "@sps/shared-utils";
import type {
  IModel as Order,
  IOrderWork,
  IOrderWorkArtifact,
  IOrderWorkFile,
  IOrderWorkPayment,
  IOrderWorkScope as IInternalScope,
  IOrderPhysicalEvidence,
} from "@sps/ecommerce/models/order/sdk/model";
import {
  orderArtifactPath,
  orderResultFiles,
  type IOrderArtifact,
  type IOrderArtifactKnowledge,
  type IOrderWorkScope,
  type IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as Subject } from "../../../index";
import { Service as PersonalSources } from "../../../../startup/social-module/profile/knowledge/personal";
import { imageOrderResult, pdfOrderResult } from "./utils";
import { LegacyReceipts } from "../../../../startup/ecommerce/order/work/receipts";

interface IPurchase extends IOrderWorkScope {
  orderId: string;
}

interface IProduceOrderResult extends IOrderWorkScope {
  eventId?: string;
  messageId?: string;
  assigneeId: string;
  assignmentRevision: number;
  executionId: string;
  original: IOrderWorkArtifact;
  preview: IOrderWorkArtifact;
}

export class Service {
  constructor(private readonly subject: Subject) {}

  get legacyReceipts() {
    return new LegacyReceipts({
      subject: this.subject,
      owner: (orderId) => this.receiptOwner(orderId),
      grant: (purchase, fileIds) => this.grantFiles(purchase, fileIds),
    });
  }

  private get work() {
    return this.subject.modules.ecommerce.order.work;
  }

  private scope(customerId: string, input: IPurchase): IInternalScope {
    return {
      customerId,
      orderId: input.orderId,
      storeId: input.storeId,
      taskId: input.taskId,
    };
  }

  private async orderChat(order: Order) {
    const { crm, ecommerce } = this.subject.modules;
    let current: Order | null = order;
    const visited = new Set<string>();
    const owner = await this.receiptOwner(order.id);
    if (!owner) {
      return;
    }
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const tasks = await crm.task.find({
        params: {
          limit: 2,
          filters: {
            and: [
              { column: "orderId", method: "eq", value: current.id },
              { column: "customerId", method: "eq", value: owner },
            ],
          },
        },
      });
      if (tasks.length) {
        const [task] = tasks;
        if (
          tasks.length === 1 &&
          (await this.subject.customerWork.workspaceChannel(task))
        ) {
          return task;
        }
        return;
      }
      if (!current.subscriptionSourceOrderId) {
        return;
      }
      current = await ecommerce.order.findById({
        id: current.subscriptionSourceOrderId,
      });
    }
    return undefined;
  }

  async postStatusChange(order: Order, previousStatus: string) {
    // The confirmed payment event carries the exact amount for a work order.
    if (order.status === "paid" && (await this.work.findByOrder(order.id))) {
      return;
    }
    const task = await this.orderChat(order);
    if (task) {
      const periodEnded =
        order.subscriptionPeriodEndsAt &&
        order.subscriptionPeriodInvoiceId &&
        new Date(order.subscriptionPeriodEndsAt).getTime() <= Date.now() &&
        ["delivered", "expired", "canceling"].includes(order.status);
      const text = periodEnded
        ? `Период подписки закончился. Статус заказа — «${orderStatusLabel(order.status, "ru")}».`
        : `Статус заказа изменился с «${orderStatusLabel(previousStatus, "ru")}» на «${orderStatusLabel(order.status, "ru")}».`;
      await this.subject.customerWork.postOrderNotice(task, {
        key: `order-status:${order.id}:${randomUUID()}`,
        source: "order-status",
        text,
      });
    }
  }

  async postRenewalInvoice(orderId: string, subjectId: string) {
    const { ecommerce } = this.subject.modules;
    const order = await ecommerce.order.findById({ id: orderId });
    if (
      !order?.subscriptionSourceOrderId ||
      order.subscriptionPeriodInvoiceId
    ) {
      return;
    }
    const task = await this.orderChat(order);
    if (!task || task.customerId !== subjectId) {
      return;
    }
    await ecommerce.order.repository.withLifecycleLock(order.id, async () => {
      const current = await ecommerce.order.findByIdExtended({ id: order.id });
      if (
        current.subscriptionPeriodInvoiceId ||
        ["canceled", "canceling", "paid", "completed"].includes(current.status)
      ) {
        return;
      }
      for (const {
        billingModulePaymentIntent,
      } of current.ordersToBillingModulePaymentIntents) {
        for (const {
          invoice,
        } of billingModulePaymentIntent.paymentIntentsToInvoices) {
          if (invoice.status !== "open") {
            continue;
          }
          await this.subject.customerWork.postOrderNotice(task, {
            key: `order-renewal:${invoice.id}`,
            source: "order-renewal",
            text: `Выставлен счёт на следующий период подписки. Номер счёта — ${invoice.id}.`,
            interaction:
              invoice.paymentUrl && /^https?:\/\//i.test(invoice.paymentUrl)
                ? {
                    inline_keyboard: [
                      [{ text: "Оплатить счёт", url: invoice.paymentUrl }],
                    ],
                  }
                : undefined,
          });
        }
      }
    });
  }

  private async owner(customerId: string, orderId: string) {
    await this.subject.ecommerceModuleOrderAssertAccess({
      subjectId: customerId,
      orderId,
    });
  }

  private async describe(
    customerId: string,
    work: IOrderWork,
  ): Promise<IOrderWorkView> {
    const descriptor = (id: string): IOrderArtifact => ({
      id,
      path: orderArtifactPath(customerId, work.orderId, id),
    });
    const delivered = Boolean(
      (work.paid && work.deliveredAt) || deliveredOrderWorkFile(work),
    );
    const result = orderResultFiles(work, descriptor);
    return {
      orderId: work.orderId,
      taskId: work.taskId,
      storeId: work.storeId,
      state: work.state,
      ...result,
      receipt:
        work.paid && work.receiptFileId ? descriptor(work.receiptFileId) : null,
      deliveryStatus: delivered ? "available" : "pending",
      trackingNumber:
        work.fulfillment.find((event) => event.stage === "in-transit")
          ?.trackingNumber ?? null,
      expertArchive:
        delivered && work.expertArchive?.length
          ? work.expertArchive
          : undefined,
    };
  }

  async read(customerId: string, input: IPurchase) {
    await this.owner(customerId, input.orderId);
    const work = await this.work.read(this.scope(customerId, input));
    return this.describe(customerId, work);
  }

  async assertPaymentStage(customerId: string, orderId: string) {
    const work = await this.work.findByOrder(orderId);
    if (isMeteredPaymentMode(work?.paymentMode)) {
      throw new Error(
        "Conflict error. This order is covered by token charges for work",
      );
    }
    if (!work || work.paid) {
      return;
    }
    if (
      work.customerId !== customerId ||
      (work.kind === "individual-service" && work.state !== "awaiting-payment")
    ) {
      throw new Error("Conflict error. The order is not awaiting payment");
    }
  }

  preparePdfResult = pdfOrderResult;
  prepareImageResult = imageOrderResult;

  async publishResultFromRun(input: IProduceOrderResult) {
    const { storeId, taskId, assigneeId, assignmentRevision, executionId } =
      input;
    const tasks = this.subject.modules.crm.task;
    return tasks.withWork(
      {
        storeId,
        taskId,
        assigneeId,
        acceptedMessageId: input.messageId,
        acceptedEventId: input.messageId ? undefined : input.eventId,
        expectedAssignmentRevision: assignmentRevision,
      },
      async ({ task, stage }) => {
        if (task.assigneeKind !== "ai" || !task.orderId) {
          throw new Error("Conflict error. The assigned run has no work order");
        }
        const scope = {
          storeId,
          taskId,
          orderId: task.orderId,
          customerId: task.customerId,
        };
        await this.owner(scope.customerId, scope.orderId);
        return this.work.withOrderLock(scope.orderId, async () => {
          const operationKey = `work-result:${executionId}`;
          const existing = await this.work.read(scope);
          const prior = existing.files.find(
            (file) => file.operationKey === operationKey,
          );
          const pricing = existing.workPricing;
          if (!pricing) {
            throw new Error(
              "Conflict error. The service offer has no work price",
            );
          }
          const result = await this.work.publishResult({
            ...scope,
            operationKey,
            actorId: assigneeId,
            original: input.original,
            preview: input.preview,
            price:
              prior?.price ??
              (pricing.mode === "fixed-result" ? pricing.price : "0"),
            currencyId: prior?.currencyId ?? pricing.currencyId,
            priceBasis: prior?.priceBasis ?? {
              kind: pricing.mode,
              stageId: stage.id,
              publicationId: task.publicationId,
              quotedAt: new Date().toISOString(),
            },
          });
          if (!prior) await this.ownPublishedFiles(assigneeId, result);
          if (existing.paid || pricing.mode === "metered") {
            await this.work.releaseOrderFile(
              { ...scope, fileId: result.id },
              (order, ids) => this.grantFiles(order, ids),
            );
            return { ...result, messageFileId: result.originalFileId };
          }
          if (stage.invoiceAfterResult) {
            await this.work.requestFixedResultPayment({
              ...scope,
              fileId: result.id,
            });
          }
          return { ...result, messageFileId: result.previewFileId };
        });
      },
    );
  }

  private async ownPublishedFiles(
    assigneeId: string,
    result: Pick<IOrderWorkFile, "originalFileId" | "previewFileId">,
  ) {
    const ownership = this.subject.module.subjectsToFileStorageModuleFiles;
    for (const fileStorageModuleFileId of [
      result.originalFileId,
      result.previewFileId,
    ]) {
      await ownership.create({
        data: {
          subjectId: assigneeId,
          fileStorageModuleFileId,
          variant: "owner",
        },
      });
    }
  }

  private async grantFiles(
    payment: { customerId: string; orderId: string },
    fileIds: string[],
  ) {
    await this.owner(payment.customerId, payment.orderId);
    const { role, subjectsToRoles } = this.subject.module;
    const { permission } = role.module;
    const slug = `order-work-artifact-${payment.orderId}`;
    const grant = await role.findOrCreate({
      data: { slug, title: slug, availableOnRegistration: false },
    });
    for (const fileId of fileIds) {
      const paths = [
        orderArtifactPath(payment.customerId, payment.orderId, fileId),
        protectedFileContentPath(payment.customerId, fileId),
      ];
      for (const path of paths) {
        for (const method of ["GET", "HEAD"]) {
          const capability = await permission.findOrCreate({
            data: { type: "HTTP", method, path },
          });
          await role.module.rolesToPermissions.findOrCreate({
            data: {
              roleId: grant.entity.id,
              permissionId: capability.entity.id,
            },
          });
        }
      }
    }
    await subjectsToRoles.findOrCreate({
      data: { subjectId: payment.customerId, roleId: grant.entity.id },
    });
  }

  async consumePayment(input: { orderId: string; eventId: string }) {
    const record = await this.work.findByOrder(input.orderId);
    if (!record) {
      throw new Error("Not Found error. Order payment event does not exist");
    }
    const tasks = this.subject.modules.crm.task;
    let queuedReply = false;
    const outcome = await tasks.withTask(record, async (task) => {
      const work = await this.work.read(record);
      const payment = work.paid;
      if (!payment || payment.id !== input.eventId) {
        throw new Error("Not Found error. Order payment event does not exist");
      }
      this.assertPaymentTask(task, work);
      const funnel = await tasks.getFunnel(work);
      const stages = funnel.definition.stages;
      const conversation = this.subject.customerWork;
      await conversation.postOrderPayment(task, payment);
      if (
        work.kind === "individual-service" &&
        work.state !== "canceled" &&
        task.outcome !== "closed-without-result"
      ) {
        const delivery =
          work.files.find((entry) => entry.releasedAt) ?? work.files.at(-1);
        if (!payment.fileId || !delivery) {
          throw new Error("Conflict error. The paid order has no draft");
        }
        const file = await this.work.releaseOrderFile(
          { ...work, fileId: delivery.id },
          (order, ids) => this.grantFiles(order, ids),
        );
        await this.postDeliveredFile(task, file.originalFileId);
        const stage = stages.find((entry) => entry.id === task.stageId);
        if (stage?.invoiceAfterResult && task.status !== "closed") {
          // With no further instructions the verified payment is the entire
          // exit condition. The original has already been sent to the buyer.
          const paymentIsFinal =
            stage.output === "chat" &&
            !stage.evidenceInstruction?.trim() &&
            stages.filter((entry) => !entry.archived).at(-1)?.id === stage.id;
          const finished =
            paymentIsFinal &&
            task.assigneeKind === "ai" &&
            task.assigneeId &&
            (
              await tasks.applyStageDecision({
                storeId: task.storeId,
                taskId: task.id,
                stageId: stage.id,
                expectedRevision: task.revision,
                expectedAssignmentRevision: task.assignmentRevision,
                assigneeId: task.assigneeId,
                decision: "advance",
              })
            ).applied;
          if (!finished) {
            queuedReply = Boolean(
              await tasks.queueSystemReply(task, { eventId: payment.id }),
            );
          }
        }
        // releaseOrderFile has verified this fixed-price payment. Commit the
        // original now, independently of the Host rendering the receipt.
        if (!isMeteredPaymentMode(work.paymentMode) && !work.receiptFileId) {
          return { needsReceipt: true as const, work, payment };
        }
      } else if (work.kind === "physical-order") {
        const moved = await this.recordPayment(work, task, stages, payment);
        const target = moved ?? (!work.receiptFileId ? task : undefined);
        const next =
          target && stages.find((stage) => stage.id === target.stageId);
        if (target && target.status !== "closed" && next) {
          queuedReply = Boolean(
            await conversation.enterPaidOrderStage(target, next, payment),
          );
        }
      }
      return {
        needsReceipt: false as const,
        result: await this.issuePaymentReceipt(task, work, payment),
      };
    });
    if (queuedReply) {
      this.subject.customerWork.wakePendingWork(record.taskId);
    }

    if (!outcome.needsReceipt) return outcome.result;
    const { work, payment } = outcome;
    const receipt =
      await this.subject.modules.ecommerce.order.receipts.forPayment(payment);
    return tasks.withTask(record, async (task) => {
      this.assertPaymentTask(task, work);
      return this.issuePaymentReceipt(task, work, payment, async () => receipt);
    });
  }

  private async issuePaymentReceipt(
    task: ITask,
    work: IOrderWork,
    payment: IOrderWorkPayment,
    render?: () => Promise<IOrderWorkArtifact>,
  ) {
    const recorded = await this.work.issueReceipt(
      { ...work, eventId: payment.id },
      (snapshot, ids) => this.grantFiles(snapshot, ids),
      render,
    );
    if (recorded.receiptFileId) {
      await this.subject.customerWork.postOrderNotice(task, {
        key: `order-receipt:${payment.id}`,
        text: "Чек об оплате заказа.",
        source: "order-receipt",
        documentId: recorded.receiptFileId,
      });
    }
    return this.describe(recorded.customerId, recorded);
  }

  private assertPaymentTask(task: ITask, work: IOrderWork) {
    if (task.orderId !== work.orderId || task.customerId !== work.customerId) {
      throw new Error("Conflict error. Payment does not match its task");
    }
  }

  private postDeliveredFile(task: ITask, fileId: string) {
    return this.subject.customerWork.postOrderNotice(task, {
      key: `order-result:${fileId}`,
      source: "order-result",
      metadata: { orderResultFileId: fileId },
      text: "Оплата подтверждена. Оригинал доступен для скачивания.",
      documentId: fileId,
    });
  }

  async publishedReceipts(customerId: string, orderId: string) {
    const links = await this.ownedReceiptLinks(customerId, orderId);
    const ids = [...new Set(links.map((link) => link.fileStorageModuleFileId))];
    if (!ids.length) {
      return [];
    }
    const metadata =
      await this.subject.modules.fileStorage.file.privateContent.metadataByIds(
        ids,
      );
    const privateIds = new Set(
      metadata
        .filter(
          (file) =>
            file.privateDigest &&
            file.mimeType &&
            file.size !== null &&
            file.size >= 0,
        )
        .map(({ id }) => id),
    );
    return ids
      .filter((id) => privateIds.has(id))
      .map((id) => ({ id, path: orderArtifactPath(customerId, orderId, id) }));
  }

  private async ownedReceiptLinks(customerId: string, orderId: string) {
    if ((await this.receiptOwner(orderId)) !== customerId) {
      return [];
    }
    return this.receiptLinks(orderId);
  }

  private async receiptOwner(orderId: string) {
    const links =
      await this.subject.module.subjectsToEcommerceModuleOrders.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleOrderId",
                method: "eq",
                value: orderId,
              },
            ],
          },
        },
      });
    const owners = new Set(links.map(({ subjectId }) => subjectId));
    const [owner] = owners;
    if (owners.size === 1 && owner) {
      return owner;
    }
    return null;
  }

  private receiptLinks(orderId: string) {
    return this.subject.modules.ecommerce.ordersToFileStorageModuleFiles.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "eq", value: orderId },
            { column: "variant", method: "eq", value: "receipt-private" },
          ],
        },
      },
    });
  }

  private async recordPayment(
    work: IOrderWork,
    task: ITask,
    stages: IFunnelStage[],
    payment: IOrderWorkPayment,
  ) {
    if (task.status === "closed") {
      return;
    }
    const stage = stages.find((entry) => entry.id === task.stageId);
    const action = stage?.actions.find(
      (entry) =>
        entry.actors.includes("system") &&
        entry.evidence.includes("external-event"),
    );
    if (!action) {
      return;
    }

    if (
      action.outcome === "completed" &&
      payment.fileId &&
      !work.resultFileId
    ) {
      return task;
    }
    const key = `order-payment:${payment.id}`;
    const prior = await this.subject.modules.crm.tasksToStages.byOperation(
      task.id,
      key,
    );
    if (prior) {
      return;
    }
    return this.subject.modules.crm.task.transition({
      storeId: work.storeId,
      taskId: work.taskId,
      expectedRevision: task.revision,
      actorId: work.customerId,
      actorKind: "system",
      causeId: payment.id,
      operationKey: key,
      actionId: action.id,
      evidence: {
        kind: "external-event",
        referenceId: payment.id,
      },
    });
  }

  async artifact(
    customerId: string,
    orderId: string,
    fileId: string,
    method: "GET" | "HEAD",
    storeId?: string,
  ) {
    if (storeId) {
      return this.subject.crmWorkspace.storeOrderArtifact(
        customerId,
        storeId,
        orderId,
        fileId,
      );
    }
    await this.owner(customerId, orderId);
    const work = await this.work.findByOrder(orderId);
    const owned =
      work?.customerId === customerId && work.orderId === orderId ? work : null;
    const preview = owned?.files.find((file) => file.previewFileId === fileId);
    if (!preview) {
      const isDelivered =
        (owned?.paid && owned.receiptFileId === fileId) ||
        owned?.files.some(
          (file) =>
            file.originalFileId === fileId && isReleasedOrderFile(owned, file),
        );
      const isReceipt =
        !isDelivered &&
        (await this.ownedReceiptLinks(customerId, orderId)).some(
          (link) => link.fileStorageModuleFileId === fileId,
        );
      const hasWorkGrant =
        isDelivered &&
        (await this.subject.protectedContent.hasGrant(
          customerId,
          orderArtifactPath(customerId, orderId, fileId),
          method,
        ));
      if (!isReceipt && !hasWorkGrant) {
        throw new Error("Not Found error. Order artifact does not exist");
      }
    }

    const file =
      await this.subject.modules.fileStorage.file.privateContent.findById({
        id: fileId,
      });
    if (!file) {
      throw new Error("Not Found error. Order artifact does not exist");
    }
    return file;
  }

  private deliveredVersion(customerId: string, work: IOrderWork | undefined) {
    if (
      work?.customerId !== customerId ||
      work.kind !== "individual-service" ||
      !work.deliveredAt ||
      !work.resultFileId ||
      work.receiptFileId === work.resultFileId ||
      work.files.some(
        ({ previewFileId }) => previewFileId === work.resultFileId,
      )
    ) {
      return undefined;
    }
    return deliveredOrderWorkFile(work);
  }

  private async knowledgeArtifact(
    customerId: string,
    work: IOrderWork | undefined,
    requireResultGrant = true,
  ) {
    if (!work) {
      return;
    }
    const version = this.deliveredVersion(customerId, work);
    if (version) {
      if (
        !version.originalName ||
        (requireResultGrant &&
          !(await this.subject.protectedContent.hasGrant(
            customerId,
            orderArtifactPath(customerId, work.orderId, version.originalFileId),
            "GET",
          )))
      ) {
        return;
      }
      return {
        id: version.originalFileId,
        versionId: version.id,
        name: version.originalName,
        mimeType: version.originalMimeType,
      };
    }
    return undefined;
  }

  async profileKnowledgeResult(customerId: string, work: IOrderWork) {
    const result = await this.knowledgeArtifact(customerId, work);
    if (
      !result ||
      !isSupportedAiChatAttachment({
        name: result.name,
        type: result.mimeType,
      })
    ) {
      return;
    }
    const personal = new PersonalSources(this.subject);
    const profileId = await personal.profileForOwner(customerId);
    if (!profileId) {
      return undefined;
    }
    const source = await personal.orderArtifact(profileId, {
      orderId: work.orderId,
      versionId: result.versionId,
    });
    return {
      ...result,
      savedToKnowledge: Boolean(source),
    };
  }

  async setArtifactKnowledge(
    customerId: string,
    orderId: string,
    artifactId: string,
    method: "POST" | "DELETE",
  ): Promise<IOrderArtifactKnowledge> {
    return this.subject.repository.withSubjectLock(
      { subjectId: customerId, savepoint: true },
      async () => {
        await this.owner(customerId, orderId);
        const work = await this.work.findByOrder(orderId);
        const result = await this.knowledgeArtifact(
          customerId,
          work,
          method === "POST",
        );
        if (work?.orderId !== orderId || result?.id !== artifactId) {
          throw new Error(
            "Not Found error. Delivered order result is unavailable",
          );
        }
        const personal = new PersonalSources(this.subject);
        const profileId = await personal.profileForOwner(customerId);
        if (!profileId) {
          throw new Error(
            "Not Found error. The personal profile is unavailable",
          );
        }
        const origin = { orderId, versionId: result.versionId };
        if (method === "DELETE") {
          await personal.removeOrderArtifact(customerId, profileId, origin);
          return { profileId, sourceId: null };
        }
        const file = await this.artifact(
          customerId,
          orderId,
          artifactId,
          "GET",
        );
        if (
          !isSupportedAiChatAttachment({ name: file.name, type: file.mimeType })
        ) {
          throw new Error(
            "Validation error. This result format cannot be indexed",
          );
        }
        const sourceId = await personal.saveOrderArtifact(
          customerId,
          profileId,
          origin,
          new File([Uint8Array.from(file.bytes)], file.name, {
            type: file.mimeType,
          }),
        );
        return { profileId, sourceId };
      },
    );
  }

  async fulfill(
    actorId: string,
    input: Omit<IOrderPhysicalEvidence, "actorId" | "customerId">,
  ) {
    const tasks = this.subject.modules.crm.task;
    return tasks.withTask(input, async (task) => {
      await this.subject.crmWorkspace.assertFulfillmentStaff(
        actorId,
        task.storeId,
      );
      if (
        task.orderId !== input.orderId ||
        task.assigneeId !== actorId ||
        task.assigneeKind !== "human"
      ) {
        throw new Error(
          "Permission error. Only the assigned store employee can record fulfillment",
        );
      }
      const work = await this.work.findByOrder(input.orderId);
      const repeated = work?.fulfillment.some(
        (event) => event.operationKey === input.operationKey,
      );
      if (task.status === "closed" && !repeated) {
        throw new Error("Conflict error. The fulfillment task is closed");
      }
      const funnel = await tasks.getFunnel(input);
      const stage = funnel.definition.stages.find(
        (entry) => entry.id === task.stageId,
      );
      const hasMilestones = funnel.definition.stages.some((entry) =>
        entry.actions.some((action) => action.deliveryStage === input.stage),
      );
      const actions =
        stage?.actions.filter(
          (entry) =>
            entry.actors.includes("system") &&
            entry.evidence.includes("delivery") &&
            (entry.deliveryStage ?? "delivered") === input.stage,
        ) ?? [];
      if (
        actions.length > 1 ||
        (hasMilestones && !actions.length && !repeated)
      ) {
        throw new Error(
          "Conflict error. The current step does not allow this fulfillment milestone",
        );
      }
      const [action] = actions;
      const event = await this.work.fulfill({
        ...input,
        actorId,
        customerId: task.customerId,
      });
      if (action && task.status !== "closed") {
        const key = `order-delivery:${event.id}`;
        const prior = await this.subject.modules.crm.tasksToStages.byOperation(
          task.id,
          key,
        );
        if (!prior) {
          await tasks.transition({
            ...input,
            actorId,
            actorKind: "system",
            expectedRevision: task.revision,
            operationKey: key,
            actionId: action.id,
            causeId: event.id,
            evidence: {
              kind: "delivery",
              orderId: input.orderId,
              deliveryId: event.id,
              stage: event.stage,
            },
          });
        }
      }
      return event;
    });
  }
}
