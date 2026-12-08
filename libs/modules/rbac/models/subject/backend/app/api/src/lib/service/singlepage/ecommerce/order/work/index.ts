import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { randomUUID } from "node:crypto";
import type { IModel as ITask } from "@sps/crm/models/task/sdk/model";
import type { IFunnelStage } from "@sps/crm/models/stage/sdk/model";
import {
  deliveredOrderWorkFile,
  orderStatusLabel,
} from "@sps/ecommerce/models/order/sdk/model";
import {
  FILE_PREVIEW_TEXT_MAX_BYTES,
  isSupportedAiChatAttachment,
} from "@sps/shared-utils";
import type {
  IModel as Order,
  IOrderWork,
  IOrderWorkArtifact,
  IOrderWorkFile,
  IOrderWorkPayment,
  IOrderWorkSharedDocument,
  IOrderWorkPurchaseQuote,
  TOrderWorkPriceBasis,
  IOrderWorkScope as IInternalScope,
  IOrderPhysicalEvidence,
} from "@sps/ecommerce/models/order/sdk/model";
import {
  orderArtifactPath,
  orderFileFeedbackOperationKey,
  orderResultFiles,
  type IOrderArtifact,
  type IOrderArtifactKnowledge,
  type IOrderWorkScope,
  type IOrderWorkView,
  type TOrderWorkDecision,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as Subject } from "../../../index";
import { Service as PersonalSources } from "../../../social-module/profile/knowledge/personal";
import {
  fixedFileCheckoutStages,
  imageOrderResult,
  isFixedFilePaymentStage,
  pdfChatDocument,
  pdfOrderResult,
  readOrderPdfText,
} from "./utils";
import { LegacyReceipts } from "./receipts";

interface IPurchase extends IOrderWorkScope {
  orderId: string;
}

interface IProduceOrderResult extends IOrderWorkScope {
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

  private legacyDraftPdf(file: IOrderWorkFile) {
    return (
      file.operationKey?.startsWith("work-result:") &&
      file.originalFileId !== file.previewFileId &&
      file.previewMimeType === "application/pdf" &&
      file.originalMimeType === "application/pdf"
    );
  }

  private async hasLegacyFullTextDraft(work: IOrderWork) {
    if (
      work.paymentMode ||
      work.kind !== "individual-service" ||
      work.state === "canceled" ||
      !work.files.some((file) => this.legacyDraftPdf(file))
    ) {
      return false;
    }
    const { crm, ecommerce } = this.subject.modules;
    const task = await crm.task.findById({ id: work.taskId });
    if (
      !task?.productId ||
      !task.offerId ||
      task.orderId !== work.orderId ||
      task.customerId !== work.customerId ||
      task.storeId !== work.storeId
    ) {
      return false;
    }
    const [offer, orderLines] = await Promise.all([
      ecommerce.storesToProducts.findById({ id: task.offerId }),
      ecommerce.ordersToProducts.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: work.orderId }],
          },
        },
      }),
    ]);
    const lines = orderLines.filter((line) => !line.parentLineId);
    const [line] = lines;
    return (
      offer?.storeId === work.storeId &&
      offer.productId === task.productId &&
      offer.settings?.closedForNewOrders === true &&
      offer.settings.fullTextDraftPreview === true &&
      lines.length === 1 &&
      line.orderId === work.orderId &&
      line.productId === offer.productId &&
      line.offerId === offer.id
    );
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
    const legacyBrief = await this.hasLegacyFullTextDraft(work);
    if (legacyBrief) {
      const draftIds = new Set(
        work.files
          .filter((file) => this.legacyDraftPdf(file))
          .map((file) => file.previewFileId),
      );
      result.files = result.files.map((file) =>
        draftIds.has(file.id)
          ? { ...file, name: "draft.txt", previewMimeType: "text/plain" }
          : file,
      );
    }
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

  preparePdfDocument = pdfChatDocument;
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
        expectedAssignmentRevision: assignmentRevision,
      },
      async ({ task, stage }) => {
        if (task.assigneeKind !== "ai" || !task.orderId) {
          throw new Error("Conflict error. The assigned run has no work order");
        }
        const ecommerce = this.subject.modules.ecommerce;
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
          const previous = existing.files.find(
            (version) => version.operationKey === operationKey,
          );
          const artifact = {
            ...scope,
            operationKey,
            actorId: assigneeId,
            original: input.original,
            preview: input.preview,
          };
          if (previous) {
            return this.work.publishResult({
              ...artifact,
              price: previous.price,
              currencyId: previous.currencyId,
              priceBasis: previous.priceBasis,
              purchaseQuote: previous.purchaseQuote,
            });
          }
          const stageBasis = {
            publicationId: task.publicationId,
            stageId: stage.id,
            quotedAt: new Date().toISOString(),
          };
          const pricing = existing.workPricing;
          if (pricing?.mode === "fixed-result") {
            const result = await this.work.publishResult({
              ...artifact,
              currencyId: pricing.currencyId,
              price: pricing.price,
              priceBasis: { ...stageBasis, kind: "fixed-result" },
            });
            await this.ownPublishedFiles(assigneeId, result);
            return result;
          }
          const cart = await ecommerce.order.findByIdCartDetails({
            id: scope.orderId,
          });
          const currencyId = cart.billingModuleCurrencyId;
          if (!currencyId) {
            throw new Error(
              "Conflict error. Choose a currency for this work order",
            );
          }
          let price: string;
          let purchaseQuote: IOrderWorkPurchaseQuote | undefined;
          let priceBasis: TOrderWorkPriceBasis = {
            ...stageBasis,
            kind: "cart-price",
          };
          const primary = cart.lines.filter((item) => !item.parentLineId);
          if (primary.length !== 1 || primary[0].offerId !== task.offerId) {
            throw new Error(
              "Conflict error. Work order does not match the task's offer",
            );
          }
          const [line] = primary;
          if (line.offerId) {
            const quote = await ecommerce.storesToProducts.quote({
              offerId: line.offerId,
              quantity: line.quantity,
              currencyId,
              lineId: line.id,
              destination: line.destination,
              services: cart.lines.flatMap((item) =>
                item.parentLineId === line.id && item.offerId
                  ? [
                      {
                        offerId: item.offerId,
                        quantity: item.quantity,
                        lineId: item.id,
                      },
                    ]
                  : [],
              ),
            });
            if (!quote || quote.amount === null || quote.issues.length) {
              throw new Error(
                "Conflict error. No current price applies to this work order",
              );
            }
            price = quote.amount;
            purchaseQuote = {
              version: quote.version,
              destination: quote.destination ?? line.destination,
              charges: quote.charges,
              lines: cart.lines.flatMap((item) =>
                item.offerId
                  ? [
                      {
                        id: item.id,
                        offerId: item.offerId,
                        quantity: item.quantity,
                        parentLineId: item.parentLineId ?? null,
                      },
                    ]
                  : [],
              ),
            };
            if (purchaseQuote.lines.length !== cart.lines.length) {
              throw new Error(
                "Conflict error. Select all offers before publishing the result price",
              );
            }
            priceBasis = {
              ...stageBasis,
              kind: "offer",
              quoteVersion: quote.version,
            };
          } else {
            const total = cart.totals.find(
              (value) => value.billingModuleCurrency.id === currencyId,
            );
            if (!total || cart.unpriced?.length) {
              throw new Error(
                "Conflict error. No current price applies to this work order",
              );
            }
            price = total.total.toFixed(8);
          }

          if (isMeteredPaymentMode(existing.paymentMode)) {
            if (Number(price) !== 0) {
              throw new Error(
                "Conflict error. A metered result requires a zero checkout price",
              );
            }
            priceBasis = { ...stageBasis, kind: "metered" };
          }

          const result = await this.work.publishResult({
            ...artifact,
            price,
            currencyId,
            priceBasis,
            purchaseQuote,
          });
          await this.ownPublishedFiles(assigneeId, result);
          return result;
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

  async decision(
    customerId: string,
    orderId: string,
    command: TOrderWorkDecision,
  ) {
    if (
      !(await this.subject.authenticationMe({ subjectId: customerId }))
        ?.authenticated
    ) {
      throw new Error("Authentication error. Sign in to decide on the result");
    }
    return this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        await this.owner(customerId, orderId);
        const scope = this.scope(customerId, { ...command, orderId });
        if (command.operation === "request-changes") {
          const view = await this.subject.modules.crm.task.withTask(
            scope,
            async (task) => {
              if (task.orderId !== orderId || task.customerId !== customerId) {
                throw new Error(
                  "Permission error. Result task does not belong to the purchase",
                );
              }
              await this.subject.customerWork.promptForResultChanges(
                task,
                command.fileId,
                command.messageId,
              );
              const work = await this.work.read(scope);
              return this.describe(customerId, work);
            },
          );
          return view;
        }
        const work = await this.work.read(scope);
        const file = work.files.find(
          (entry) => entry.previewFileId === command.fileId,
        );
        if (!file) {
          throw new Error(
            "Not Found error. The file does not belong to this order",
          );
        }

        const replay = work.decisions.some(
          (entry) => entry.operationKey === command.operationKey,
        );
        if (!replay) {
          this.work.assertCurrentFile(work, file);
        }

        const request = {
          ...scope,
          fileId: file.id,
          operationKey: command.operationKey,
        };
        if (command.operation === "decline") {
          const revised = await this.subject.modules.crm.task.withTask(
            scope,
            async () => {
              const decided = await this.work.decline({
                ...request,
                reason: command.reason,
              });
              if (!replay) {
                await this.subject.customerWork.execute(customerId, {
                  operation: "message",
                  storeId: scope.storeId,
                  taskId: scope.taskId,
                  operationKey: orderFileFeedbackOperationKey(
                    file.id,
                    command.operationKey,
                  ),
                  text: command.reason,
                });
              }
              return decided;
            },
          );
          return this.describe(customerId, revised);
        }

        if (
          !work.decisions.some(
            (entry) => entry.operationKey === request.operationKey,
          )
        ) {
          await this.work.assertResultQuantitySnapshot(orderId, file);
          const crm = this.subject.modules.crm;
          return crm.task.withTask(scope, async (task) => {
            if (
              task.customerId !== customerId ||
              task.orderId !== orderId ||
              (task.status === "closed" && task.outcome !== "completed")
            ) {
              throw new Error(
                "Permission error. Result task does not belong to the purchase",
              );
            }
            const fixedResult = work.workPricing?.mode === "fixed-result";
            const funnel = await crm.task.getFunnel(scope);
            const stage = funnel.definition.stages.find(
              (entry) => entry.id === task.stageId,
            );
            if (task.status === "closed") {
              if (!fixedResult || !stage) {
                throw new Error(
                  "Conflict error. The result task is already closed",
                );
              }
              await this.work.accept(request);
              await this.completeTask(task);
              return this.describe(customerId, await this.work.read(scope));
            }
            const acceptance =
              stage?.actions.filter(
                (entry) =>
                  entry.actors.includes("system") &&
                  entry.evidence.includes("result-accepted"),
              ) ?? [];
            if (
              acceptance.length === 0 &&
              work.decisions.some((entry) => entry.kind === "accepted")
            ) {
              const revised = await this.work.accept(request);
              return this.describe(customerId, revised);
            }
            if (acceptance.length !== 1) {
              throw new Error(
                "Conflict error. The current stage needs one result acceptance action",
              );
            }
            if (
              isMeteredPaymentMode(work.paymentMode) &&
              acceptance[0].outcome !== "completed"
            ) {
              throw new Error(
                "Conflict error. Accepting a metered result must complete the task",
              );
            }
            const revised = await this.work.accept(request);
            const moved = await crm.task.transition({
              ...scope,
              actorId: customerId,
              actorKind: "system",
              expectedRevision: task.revision,
              operationKey: `result-accepted:${command.operationKey}`,
              actionId: acceptance[0].id,
              evidence: {
                kind: "result-accepted",
                orderId,
                fileId: file.id,
              },
            });
            const next = funnel.definition.stages.find(
              (entry) => entry.id === moved.stageId,
            );
            if (isMeteredPaymentMode(revised.paymentMode)) {
              return this.deliverIncludedResult(request, moved);
            }
            if (fixedResult && stage) {
              const checkout = fixedFileCheckoutStages(
                funnel.definition.stages,
                stage.id,
              );
              if (
                checkout &&
                isFixedFilePaymentStage(moved, checkout.paymentStage)
              ) {
                return this.beginFixedFileCheckout(
                  moved,
                  checkout.paymentStage,
                  revised,
                  file.id,
                );
              }
            }
            if (next) {
              if (moved.status === "closed") {
                if (fixedResult) {
                  await this.completeTask(moved);
                } else {
                  await this.subject.customerWork.beginOrderCheckout(
                    moved,
                    next,
                  );
                }
              } else {
                const assigned =
                  await this.subject.customerWork.assignStageEmployee(
                    moved,
                    next,
                  );
                await this.subject.customerWork.queueStageEntry(assigned);
              }
            }
            const current =
              fixedResult && moved.status === "closed"
                ? await this.work.read(scope)
                : revised;
            return this.describe(customerId, current);
          });
        }
        const revised = await this.work.accept(request);
        if (isMeteredPaymentMode(revised.paymentMode)) {
          const task = await this.subject.modules.crm.task.get(scope);
          return this.deliverIncludedResult(request, task);
        }
        if (
          revised.workPricing?.mode === "fixed-result" &&
          !revised.paid &&
          revised.acceptedFileId === file.id
        ) {
          return this.subject.modules.crm.task.withTask(scope, async (task) => {
            const {
              definition: { stages },
            } = await this.subject.modules.crm.task.getFunnel(scope);
            const checkout = await this.acceptedFileCheckoutStages(
              revised,
              stages,
            );
            if (
              checkout &&
              isFixedFilePaymentStage(task, checkout.paymentStage)
            ) {
              return this.beginFixedFileCheckout(
                task,
                checkout.paymentStage,
                revised,
                file.id,
              );
            }
            return this.describe(customerId, revised);
          });
        }
        return this.describe(customerId, revised);
      },
    );
  }

  async declineFromChat(
    task: ITask,
    command: Extract<TOrderWorkDecision, { operation: "decline" }>,
  ) {
    if (
      !task.orderId ||
      task.status === "closed" ||
      !(await this.subject.authenticationMe({ subjectId: task.customerId }))
        ?.authenticated
    ) {
      throw new Error("Authentication error. Sign in to decide on the result");
    }
    await this.owner(task.customerId, task.orderId);
    const scope = this.scope(task.customerId, {
      ...command,
      orderId: task.orderId,
    });
    const work = await this.work.read(scope);
    const file = work.files.at(-1);
    if (file?.previewFileId !== command.fileId) {
      throw new Error("Conflict error. This file is no longer awaiting review");
    }
    await this.work.decline({
      ...scope,
      fileId: file.id,
      operationKey: command.operationKey,
      reason: command.reason,
    });
    return file.id;
  }

  private async deliverIncludedResult(
    request: IInternalScope & { fileId: string },
    task: ITask,
  ) {
    const delivered = await this.work.releaseIncludedFile(
      request,
      (scope, ids) => this.grantFiles(scope, ids),
    );
    if (delivered.resultFileId) {
      await this.subject.customerWork.postOrderNotice(task, {
        key: `order-result:${delivered.resultFileId}`,
        source: "order-result",
        text: "Результат принят. Оригинал доступен для скачивания.",
        documentId: delivered.resultFileId,
      });
    }
    return this.describe(request.customerId, delivered);
  }

  accept(
    customerId: string,
    input: IPurchase & { fileId: string; operationKey: string },
  ) {
    const { orderId, ...command } = input;
    return this.decision(customerId, orderId, {
      ...command,
      operation: "accept",
    });
  }

  decline(
    customerId: string,
    input: IPurchase & {
      fileId: string;
      operationKey: string;
      reason: string;
    },
  ) {
    const { orderId, ...command } = input;
    return this.decision(customerId, orderId, {
      ...command,
      operation: "decline",
    });
  }

  async recordSharedMeteredDocument(
    scope: IInternalScope,
    document: IOrderWorkSharedDocument,
  ) {
    if ((await this.receiptOwner(scope.orderId)) !== scope.customerId) {
      throw new Error("Not Found error. The order owner is unavailable");
    }
    await this.work.recordMeteredDocument(scope, document);
    await this.grantFiles(scope, [document.fileId]);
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

  private async acceptedFileCheckoutStages(
    work: IOrderWork,
    stages: IFunnelStage[],
  ) {
    if (
      work.workPricing?.mode !== "fixed-result" ||
      !work.acceptedFileId ||
      isMeteredPaymentMode(work.paymentMode)
    ) {
      return;
    }
    if (!stages.some((stage) => stage.behavior === "external-event")) {
      return;
    }
    const accepted = work.decisions.find(
      (decision) =>
        decision.kind === "accepted" && decision.fileId === work.acceptedFileId,
    );
    if (!accepted) {
      return;
    }
    const transition = await this.subject.modules.crm.tasksToStages.byOperation(
      work.taskId,
      `result-accepted:${accepted.operationKey}`,
    );
    const evidence = transition?.detail.evidence;
    if (
      transition?.kind !== "transitioned" ||
      evidence?.kind !== "result-accepted" ||
      evidence.orderId !== work.orderId ||
      evidence.fileId !== work.acceptedFileId
    ) {
      return;
    }
    const reviewStageId = transition.detail.previousStageId;
    if (!reviewStageId) {
      return;
    }
    const checkout = fixedFileCheckoutStages(stages, reviewStageId);
    return checkout?.paymentStage.id === transition.detail.stageId
      ? checkout
      : undefined;
  }

  private async fileCheckoutForTask(work: IOrderWork) {
    const {
      definition: { stages },
    } = await this.subject.modules.crm.task.getFunnel(work);
    return this.acceptedFileCheckoutStages(work, stages);
  }

  async allowsFixedFileCheckout(task: ITask, work: IOrderWork) {
    const checkout = await this.fileCheckoutForTask(work);
    return Boolean(
      checkout && isFixedFilePaymentStage(task, checkout.paymentStage),
    );
  }

  private async beginFixedFileCheckout(
    task: ITask,
    stage: IFunnelStage,
    work: IOrderWork,
    fileId: string,
  ) {
    await this.work.requestFixedResultPayment({ ...work, fileId });
    const payable = await this.work.read(work);
    if (!payable.paid && payable.state !== "awaiting-payment") {
      throw new Error("Conflict error. The accepted result cannot be paid for");
    }
    await this.subject.customerWork.beginOrderCheckout(task, stage);
    return this.describe(work.customerId, payable);
  }

  async completeTask(task: ITask) {
    if (
      !task.orderId ||
      task.status !== "closed" ||
      task.outcome !== "completed"
    ) {
      return;
    }
    const work = await this.work.findByOrder(task.orderId);
    if (
      work?.workPricing?.mode !== "fixed-result" ||
      work.paid ||
      work.taskId !== task.id ||
      work.storeId !== task.storeId ||
      work.customerId !== task.customerId
    ) {
      return;
    }
    await this.work.completeFixedDiscussion(work);
    const funnel = await this.subject.modules.crm.task.getFunnel(work);
    const stage = funnel.definition.stages.find(
      ({ id }) => id === task.stageId,
    );
    if (stage) {
      await this.subject.customerWork.beginOrderCheckout(task, stage);
    }
  }

  async consumePayment(input: { orderId: string; eventId: string }) {
    const record = await this.work.findByOrder(input.orderId);
    if (!record) {
      throw new Error("Not Found error. Order payment event does not exist");
    }
    const tasks = this.subject.modules.crm.task;
    let queuedReply = false;
    const result = await tasks.withTask(record, async (task) => {
      const work = await this.work.read(record);
      const payment = work.paid;
      if (!payment || payment.id !== input.eventId) {
        throw new Error("Not Found error. Order payment event does not exist");
      }
      if (
        task.orderId !== work.orderId ||
        task.customerId !== work.customerId
      ) {
        throw new Error("Conflict error. Payment does not match its task");
      }
      const funnel = await tasks.getFunnel(work);
      const stages = funnel.definition.stages;
      const conversation = this.subject.customerWork;
      const messageId = await conversation.postOrderPayment(task, payment);
      const checkout = await this.acceptedFileCheckoutStages(work, stages);
      if (checkout && task.status !== "closed") {
        if (!payment.fileId || payment.fileId !== work.acceptedFileId) {
          throw new Error(
            "Conflict error. Payment does not match the accepted result",
          );
        }
        const target = isFixedFilePaymentStage(task, checkout.paymentStage)
          ? await this.recordPayment(
              work,
              task,
              [checkout.paymentStage],
              payment,
            )
          : task;
        if (
          !target ||
          target.stageId !== checkout.deliveryStage.id ||
          target.status !== "active"
        ) {
          throw new Error(
            "Conflict error. The paid result did not enter the configured delivery stage",
          );
        }
        const assigned = await conversation.assignStageEmployee(
          target,
          checkout.deliveryStage,
        );
        const delivered = await this.releasePaidFile(
          work,
          payment,
          payment.fileId,
        );
        await this.postDeliveredFile(assigned, delivered.originalFileId);
        const completed = await this.finishAgentFileStage(
          assigned,
          checkout.deliveryStage,
          delivered.originalFileId,
          { paymentId: payment.id, fileId: payment.fileId },
        );
        if (
          completed?.status !== "closed" ||
          completed.outcome !== "completed"
        ) {
          throw new Error(
            "Conflict error. Delivery did not complete the configured stage",
          );
        }
      } else if (!checkout && !(payment.fileId && work.deliveredAt)) {
        const moved = await this.recordPayment(work, task, stages, payment);
        const target = moved ?? (!work.receiptFileId ? task : undefined);
        const next =
          target && stages.find((stage) => stage.id === target.stageId);
        if (target && target.status !== "closed" && next) {
          queuedReply = Boolean(
            await conversation.enterPaidOrderStage(
              target,
              next,
              messageId,
              payment,
            ),
          );
        }
        const terminal = moved ?? task;
        if (
          payment.fileId &&
          terminal.status === "closed" &&
          terminal.outcome === "completed"
        ) {
          const delivered = await this.releasePaidFile(
            work,
            payment,
            payment.fileId,
          );
          await this.postDeliveredFile(terminal, delivered.originalFileId);
        }
      }
      const recorded = await this.work.issueReceipt(
        { ...work, eventId: payment.id },
        (snapshot, ids) => this.grantFiles(snapshot, ids),
      );
      if (recorded.receiptFileId) {
        await conversation.postOrderNotice(task, {
          key: `order-receipt:${payment.id}`,
          text: "Чек об оплате заказа.",
          source: "order-receipt",
          documentId: recorded.receiptFileId,
        });
      }
      return this.describe(recorded.customerId, recorded);
    });
    if (queuedReply) {
      this.subject.customerWork.wakePendingWork(record.taskId);
    }
    return result;
  }

  private releasePaidFile(
    work: IInternalScope,
    payment: IOrderWorkPayment,
    fileId: string,
  ) {
    return this.work.releasePaidFile(
      { ...work, eventId: payment.id, fileId },
      (scope, ids) => this.grantFiles(scope, ids),
    );
  }

  private postDeliveredFile(task: ITask, fileId: string) {
    return this.subject.customerWork.postOrderNotice(task, {
      key: `order-result:${fileId}`,
      source: "order-result",
      text: "Оплата подтверждена. Оригинал доступен для скачивания.",
      documentId: fileId,
    });
  }

  async canAgentDeliverFile(work: IOrderWork) {
    if (work.workPricing?.mode !== "fixed-result" || !work.acceptedFileId) {
      return true;
    }
    return !(await this.fileCheckoutForTask(work));
  }

  async releaseAgentFile(
    task: ITask,
    selection: { paymentId: string; fileId: string },
  ) {
    if (
      !task.orderId ||
      task.assigneeKind !== "ai" ||
      !task.assigneeId ||
      task.status !== "active"
    ) {
      throw new Error(
        "Conflict error. This assignment cannot deliver an order file",
      );
    }
    const work = await this.work.findByOrder(task.orderId);
    if (!work || !(await this.canAgentDeliverFile(work))) {
      throw new Error(
        "Conflict error. The current stage cannot deliver the paid result",
      );
    }
    return this.work.releasePaidFile(
      {
        storeId: task.storeId,
        taskId: task.id,
        customerId: task.customerId,
        orderId: task.orderId,
        eventId: selection.paymentId,
        fileId: selection.fileId,
      },
      (payment, ids) => this.grantFiles(payment, ids),
    );
  }

  async finishAgentFileStage(
    task: ITask,
    stage: IFunnelStage,
    fileId: string,
    selection: { paymentId: string; fileId: string },
  ) {
    if (!task.orderId || !task.assigneeId) {
      throw new Error("Conflict error. No assigned work order");
    }
    const work = await this.work.findByOrder(task.orderId);
    if (
      !work?.paid ||
      work.paid.id !== selection.paymentId ||
      work.paid.fileId !== selection.fileId ||
      !work.deliveredAt ||
      work.resultFileId !== fileId
    ) {
      throw new Error("Conflict error. The order file has not been delivered");
    }
    const payment = work.paid;
    const paymentAction = stage.actions.find(
      (action) =>
        action.outcome === "completed" &&
        action.actors.includes("system") &&
        action.evidence.includes("external-event"),
    );
    if (paymentAction) {
      return this.recordPayment(work, task, [stage], payment);
    }
    const action = stage.actions.find(
      (entry) =>
        entry.actors.includes("system") &&
        (entry.evidence.includes("delivery") ||
          entry.evidence.includes("file-access")),
    );
    if (!action) {
      return undefined;
    }
    const evidence = action.evidence.includes("delivery")
      ? {
          kind: "delivery" as const,
          orderId: task.orderId,
          deliveryId: fileId,
          stage: "delivered" as const,
        }
      : {
          kind: "file-access" as const,
          orderId: task.orderId,
          grantId: fileId,
        };
    return this.subject.modules.crm.task.transition({
      storeId: task.storeId,
      taskId: task.id,
      expectedRevision: task.revision,
      actorId: task.assigneeId,
      actorKind: "system",
      causeId: payment.id,
      operationKey: `order-file-delivery:${payment.id}`,
      actionId: action.id,
      evidenceReference: "order-file",
      evidence,
    });
  }

  async publishedReceipts(customerId: string, orderId: string) {
    const owners = await this.receiptOwner(orderId);
    if (owners !== customerId) {
      return [];
    }
    const links = await this.receiptLinks(orderId);
    const ids = links.map((link) => link.fileStorageModuleFileId);
    if (ids.length) {
      await this.subject.modules.ecommerce.order.repository.withLifecycleLock(
        orderId,
        async () => {
          if ((await this.receiptOwner(orderId)) === customerId) {
            await this.grantFiles({ customerId, orderId }, ids);
          }
        },
      );
    }
    return ids.map((id) => ({
      id,
      path: orderArtifactPath(customerId, orderId, id),
    }));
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
    if (owned?.sharedDocument?.fileId === fileId) {
      if (!(await this.hasSharedDocumentGrant(customerId, owned, method))) {
        throw new Error("Not Found error. Order artifact does not exist");
      }
      const file = await this.readSharedDocument(owned.sharedDocument);
      if (!file) {
        throw new Error("Not Found error. Order artifact does not exist");
      }
      return file;
    }
    const preview = owned?.files.find((file) => file.previewFileId === fileId);
    if (
      owned &&
      preview &&
      this.legacyDraftPdf(preview) &&
      (await this.hasLegacyFullTextDraft(owned))
    ) {
      const draft = await this.legacyDraftText(preview);
      return {
        id: preview.previewFileId,
        name: "draft.txt",
        mimeType: "text/plain",
        bytes: draft,
        size: draft.length,
      };
    }
    if (!preview) {
      const isDelivered =
        (owned?.paid && owned.receiptFileId === fileId) ||
        deliveredOrderWorkFile(owned)?.originalFileId === fileId;
      const isReceipt =
        !isDelivered &&
        (await this.receiptOwner(orderId)) === customerId &&
        (await this.receiptLinks(orderId)).some(
          (link) => link.fileStorageModuleFileId === fileId,
        );
      if (
        (!isDelivered && !isReceipt) ||
        !(await this.subject.protectedFile.hasGrant(
          customerId,
          orderArtifactPath(customerId, orderId, fileId),
          method,
        ))
      ) {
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

  async readFullTextDraft(work: IOrderWork, fileId: string) {
    const file = work.files.find(({ id }) => id === fileId);
    if (!file || file.invalidatedByCartEdit) {
      return undefined;
    }
    if (
      isMeteredPaymentMode(work.paymentMode) &&
      file.previewMimeType === "text/plain"
    ) {
      const preview =
        await this.subject.modules.fileStorage.file.privateContent.findById({
          id: file.previewFileId,
          mimeType: "text/plain",
          maxBytes: FILE_PREVIEW_TEXT_MAX_BYTES,
        });
      if (!preview) {
        throw new Error("Conflict error. The previous draft is unavailable");
      }
      return preview.bytes;
    }
    if (
      this.legacyDraftPdf(file) &&
      (await this.hasLegacyFullTextDraft(work))
    ) {
      return this.legacyDraftText(file);
    }
    return undefined;
  }

  private async legacyDraftText(file: IOrderWorkFile) {
    const source =
      await this.subject.modules.fileStorage.file.privateContent.findById({
        id: file.originalFileId,
        mimeType: "application/pdf",
        maxBytes: FILE_PREVIEW_TEXT_MAX_BYTES,
      });
    if (!source) {
      throw new Error("Not Found error. The draft is unavailable");
    }
    const text = await readOrderPdfText(source.bytes);
    const bytes = Buffer.from(text);
    if (!bytes.length || bytes.length > FILE_PREVIEW_TEXT_MAX_BYTES) {
      throw new Error("Conflict error. The draft is unavailable");
    }
    return bytes;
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

  private async hasSharedDocumentGrant(
    customerId: string,
    work: IOrderWork,
    method: "GET" | "HEAD",
  ) {
    const document = work.sharedDocument;
    return (
      work.kind === "individual-service" &&
      isMeteredPaymentMode(work.paymentMode) &&
      work.state === "completed" &&
      work.customerId === customerId &&
      Boolean(this.work.tariff(work)) &&
      document !== undefined &&
      (await this.receiptOwner(work.orderId)) === customerId &&
      (await this.subject.protectedFile.hasGrant(
        customerId,
        orderArtifactPath(customerId, work.orderId, document.fileId),
        method,
      ))
    );
  }

  private readSharedDocument(document: IOrderWorkSharedDocument) {
    return this.subject.modules.fileStorage.file.privateContent.findById({
      id: document.fileId,
      digest: document.digest,
      mimeType: document.mimeType,
    });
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
          !(await this.subject.protectedFile.hasGrant(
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
    const document = work.sharedDocument;
    if (
      !document ||
      !(await this.hasSharedDocumentGrant(customerId, work, "GET"))
    ) {
      return;
    }
    return {
      id: document.fileId,
      versionId: document.fileId,
      name: document.name,
      mimeType: document.mimeType,
    };
  }

  async profileKnowledgeResult(customerId: string, work: IOrderWork) {
    const result = await this.knowledgeArtifact(customerId, work);
    if (
      !result ||
      !isSupportedAiChatAttachment({
        name: result.name,
        type: result.mimeType,
      }) ||
      (work.sharedDocument?.fileId === result.id &&
        !(await this.readSharedDocument(work.sharedDocument)))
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
