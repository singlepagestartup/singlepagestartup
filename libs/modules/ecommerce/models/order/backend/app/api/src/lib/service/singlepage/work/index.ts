import Decimal from "decimal.js";
import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  assertSingleUnitPerOrder,
  logger,
  moneyFromMinorUnits,
  moneyMinorUnits,
} from "@sps/backend-utils";
import { isLegacyOrderReceipt } from "@sps/file-storage/models/file/sdk/model";
import { offerUsesOrderDiscussion } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type {
  IDecideOrderWorkResult,
  IDeclineOrderWorkResult,
  IOrderWork as IWork,
  IOrderPhysicalEvidence,
  IAcceptedOrderWorkCheckout,
  IOrderWorkCheckout,
  IOrderWorkOrderLine,
  IOrderWorkPayment,
  IOrderWorkPurchaseQuote,
  IOrderWorkScope,
  IOrderWorkSharedDocument,
  IOrderWorkFile,
  IPublishOrderWorkResult,
  IRegisterOrderWork,
} from "@sps/ecommerce/models/order/sdk/model";
import type { Service as Order } from "../index";

function requestHash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function contentHash(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export class Service {
  constructor(private readonly order: Order) {}

  paymentId(payment: IOrderWorkPayment) {
    const id = payment.transactionId ?? payment.paymentIntentId;
    if (!id)
      throw new Error("Conflict error. The paid work has no payment reference");
    return id;
  }

  tariff(work: Pick<IRegisterOrderWork, "workTariff"> | null | undefined) {
    return work?.workTariff;
  }

  withOrderLock<T>(orderId: string, operation: () => Promise<T>) {
    return this.order.repository.withLifecycleLock(orderId, operation);
  }

  private verifyScope(record: IWork, input: IOrderWorkScope) {
    if (
      record.orderId !== input.orderId ||
      record.taskId !== input.taskId ||
      record.customerId !== input.customerId ||
      record.storeId !== input.storeId
    ) {
      throw new Error(
        "Not Found error. Order work does not belong to this purchase",
      );
    }
  }

  private async require(input: IOrderWorkScope) {
    const record = await this.order.repository.fulfillmentForOrder(
      input.orderId,
    );
    if (!record) {
      throw new Error("Not Found error. Order work does not exist");
    }

    this.verifyScope(record, input);
    return record;
  }

  private file(record: IWork, fileId: string) {
    const file = record.files.find(
      (candidate) =>
        candidate.id === fileId || candidate.legacyMessageId === fileId,
    );
    if (!file) {
      throw new Error(
        "Not Found error. Result file does not belong to the order",
      );
    }
    return file;
  }

  assertCurrentFile(record: IWork, file: IOrderWorkFile) {
    const changesRequested = record.decisions.some(
      (decision) => decision.fileId === file.id && decision.kind === "declined",
    );
    if (
      record.files.at(-1)?.id !== file.id ||
      file.invalidatedByCartEdit ||
      changesRequested
    ) {
      throw new Error("Conflict error. This file is no longer awaiting review");
    }
  }

  async register(input: IRegisterOrderWork) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const order = await this.order.findById({ id: input.orderId });
      if (!order) {
        throw new Error("Not Found error. Order does not exist");
      }

      const previous = await this.order.repository.fulfillmentForOrder(
        input.orderId,
      );
      if (previous) {
        this.verifyScope(previous, input);
        if (
          previous.kind !== input.kind ||
          (!previous.workPricing &&
            isMeteredPaymentMode(previous.paymentMode) !==
              isMeteredPaymentMode(input.paymentMode))
        ) {
          throw new Error(
            "Conflict error. Another work type is active for the order",
          );
        }
        return previous;
      }
      if (order.status !== "new" || order.type !== "cart") {
        throw new Error(
          "Conflict error. Work can be registered only on a new draft order",
        );
      }

      const { workPricing, workPurchaseQuote } =
        await this.capturePricing(input);
      let workTariff = workPricing ? undefined : input.workTariff;
      if (workPricing?.mode === "metered") {
        const { mode, ...tariff } = workPricing;
        workTariff = tariff;
      }
      const now = new Date().toISOString();
      let state: IWork["state"] = "awaiting-payment";
      if (input.kind === "individual-service") {
        state = workTariff ? "in-progress" : "awaiting-result";
      }
      const assignments =
        await this.order.module.storesToBillingModuleWallets.current({
          storeId: input.storeId,
          role: "work-funding",
        });
      const workFundingWallets = assignments.flatMap((assignment) =>
        assignment.currencyId
          ? [
              {
                assignmentId: assignment.id,
                walletId: assignment.walletId,
                currencyId: assignment.currencyId,
              },
            ]
          : [],
      );
      const record: IWork = {
        workFundingWallets,
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        files: [],
        decisions: [],
        fulfillment: [],
        acceptedFileId: null,
        paid: null,
        expertArchive: null,
        deliveredAt: null,
        receiptFileId: null,
        resultFileId: null,
        paidDispatchedAt: null,
        orderId: input.orderId,
        storeId: input.storeId,
        taskId: input.taskId,
        customerId: input.customerId,
        kind: input.kind,
        ...(workPricing && { workPricing }),
        ...(workPurchaseQuote && { workPurchaseQuote }),
        ...(workTariff && { workTariff }),
        ...((workPricing?.mode === "metered" ||
          (!workPricing && isMeteredPaymentMode(input.paymentMode))) && {
          paymentMode: "metered" as const,
        }),
        state,
      };
      return this.order.repository.saveFulfillment(input.orderId, record);
    });
  }

  private async capturePricing(input: IRegisterOrderWork): Promise<{
    workPricing?: IWork["workPricing"];
    workPurchaseQuote?: IOrderWorkPurchaseQuote;
  }> {
    if (input.kind !== "individual-service" || !input.offerId) {
      if (input.workPricing) {
        throw new Error(
          "Validation error. Work pricing requires a selected service offer",
        );
      }
      return {};
    }

    const offers = this.order.module.storesToProducts;
    await this.order.ordersToBillingModulePaymentIntents.lockOffers({
      offerIds: [input.offerId],
    });
    const [offer, workPricing, lines] = await Promise.all([
      offers.findById({ id: input.offerId }),
      offers.workPricing(input.offerId),
      this.order.module.ordersToProducts.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: input.orderId }],
          },
        },
      }),
    ]);
    const primary = lines.filter(({ parentLineId }) => !parentLineId);
    if (
      offer?.storeId !== input.storeId ||
      primary.length !== 1 ||
      primary[0].offerId !== input.offerId ||
      primary[0].productId !== offer.productId
    ) {
      throw new Error(
        "Conflict error. The order does not match the selected service offer",
      );
    }
    if (
      input.workPricing &&
      !isDeepStrictEqual(workPricing, input.workPricing)
    ) {
      throw new Error(
        "Conflict error. Work pricing changed before order placement",
      );
    }
    if (workPricing?.mode !== "fixed-result") {
      return { workPricing };
    }

    const selection = this.order.module.ordersToProducts.offerSelection(
      lines,
      workPricing.currencyId,
    );
    const quote = await offers.quote(selection);
    if (
      !quote ||
      quote.issues.length ||
      quote.amount === null ||
      !new Decimal(quote.amount).equals(workPricing.price) ||
      !isDeepStrictEqual(quote.workPricing, workPricing)
    ) {
      throw new Error(
        "Conflict error. The order selection does not match the fixed result price",
      );
    }
    return {
      workPricing,
      workPurchaseQuote: {
        charges: quote.charges,
        destination: quote.destination,
        version: quote.version,
        lines: lines.flatMap(({ id, offerId, quantity, parentLineId }) =>
          offerId
            ? [{ id, offerId, quantity, parentLineId: parentLineId ?? null }]
            : [],
        ),
      },
    };
  }

  async selectedWorkPayer(input: IOrderWorkScope) {
    await this.require(input);
    const payers = await this.order.module.ordersToBillingModuleWallets.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "eq", value: input.orderId },
            { column: "variant", method: "eq", value: "work-payer" },
          ],
        },
      },
    });
    if (payers.length > 1) {
      throw new Error(
        "Conflict error. The order has more than one payer wallet",
      );
    }
    return payers[0]?.billingModuleWalletId;
  }

  async startServiceDiscussion(input: IOrderWorkScope) {
    await this.order.repository.withLifecycleLock(input.orderId, async () => {
      const work = await this.require(input);
      if (work.kind !== "individual-service") {
        return;
      }
      const order = await this.order.findById({ id: input.orderId });
      if (order?.type === "cart" && order.status === "new" && !work.paid) {
        await this.order.update({
          id: input.orderId,
          data: { type: "history", status: "delivering" },
        });
      }
    });
  }

  async recordMeteredDocument(
    input: IOrderWorkScope,
    document: IOrderWorkSharedDocument,
  ) {
    await this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      if (
        work.kind !== "individual-service" ||
        !isMeteredPaymentMode(work.paymentMode) ||
        !this.tariff(work) ||
        (work.state !== "in-progress" && work.state !== "awaiting-result")
      ) {
        throw new Error(
          "Conflict error. The order cannot attach a work document",
        );
      }
      if (
        work.sharedDocument &&
        work.sharedDocument.eventRevision >= document.eventRevision
      ) {
        return;
      }
      await this.order.repository.patchFulfillment(input.orderId, {
        sharedDocument: document,
      });
    });
  }

  async completeMeteredDiscussion(
    input: IOrderWorkScope,
    verifyOwner: () => Promise<boolean>,
  ) {
    await this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      if (
        work.kind !== "individual-service" ||
        !isMeteredPaymentMode(work.paymentMode) ||
        !this.tariff(work) ||
        (work.state !== "in-progress" && work.state !== "awaiting-result") ||
        work.files.length > 0 ||
        !(await verifyOwner())
      ) {
        return;
      }
      const order = await this.order.findById({ id: input.orderId });
      if (
        !order ||
        !["new", "delivering", "completed"].includes(order.status)
      ) {
        return;
      }
      await this.order.update({
        id: input.orderId,
        data: { type: "history", status: "completed" },
      });
      await this.order.repository.patchFulfillment(input.orderId, {
        state: "completed",
      });
    });
  }

  completeFixedDiscussion(input: IOrderWorkScope) {
    return this.requestFixedPayment(input);
  }

  requestFixedResultPayment(input: IOrderWorkScope & { fileId: string }) {
    return this.requestFixedPayment(input, input.fileId);
  }

  private async requestFixedPayment(input: IOrderWorkScope, fileId?: string) {
    await this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      const hasFinishedResult =
        work.state === "accepted" &&
        Boolean(work.acceptedFileId) &&
        (fileId === undefined ||
          (work.acceptedFileId === fileId &&
            work.files.some(
              (file) => file.id === fileId && !file.invalidatedByCartEdit,
            )));
      const hasNoResult =
        !fileId && work.state === "awaiting-result" && !work.files.length;
      if (
        work.workPricing?.mode !== "fixed-result" ||
        (!hasFinishedResult && !hasNoResult) ||
        !work.workPurchaseQuote
      ) {
        return;
      }
      const order = await this.order.findById({ id: input.orderId });
      if (!order || !["new", "delivering"].includes(order.status)) {
        return;
      }
      await this.order.update({
        id: input.orderId,
        data: { type: "history", status: "delivering" },
      });
      await this.order.repository.patchFulfillment(input.orderId, {
        state: "awaiting-payment",
      });
    });
  }

  statesForCustomer(customerId: string, orderIds: string[]) {
    return this.order.repository.fulfillmentStatesForCustomer(
      customerId,
      orderIds,
    );
  }

  findByOrder(orderId: string) {
    return this.order.repository.fulfillmentForOrder(orderId);
  }

  async isProtectedLegacyReceipt(input: { relativePath: string }) {
    const files =
      await this.order.modules.fileStorage.file.findStoredObjectMetadata([
        input.relativePath,
      ]);
    if (files.some(isLegacyOrderReceipt)) {
      return true;
    }
    const protectedIds = await this.linkedReceiptFileIds(
      files.map(({ id }) => id),
    );
    return protectedIds.size > 0;
  }

  async protectedReceiptFileIds(files: Array<{ id: string; file: string }>) {
    const storage = this.order.modules.fileStorage.file;
    const metadata = await storage.findStoredObjectMetadata(
      files.map(({ file }) => file),
    );
    const ids = [...new Set([...files, ...metadata].map(({ id }) => id))];
    const linkedIds = await this.linkedReceiptFileIds(ids);
    const protectedLocations = new Set(
      metadata
        .filter((file) => isLegacyOrderReceipt(file) || linkedIds.has(file.id))
        .map(({ file }) => storage.storedObjectKey(file)),
    );
    return new Set(
      files
        .filter(
          ({ id, file }) =>
            linkedIds.has(id) ||
            protectedLocations.has(storage.storedObjectKey(file)),
        )
        .map(({ id }) => id),
    );
  }

  private async linkedReceiptFileIds(ids: string[]) {
    if (!ids.length) {
      return new Set<string>();
    }
    const links = await this.order.module.ordersToFileStorageModuleFiles.find({
      params: {
        filters: {
          and: [
            {
              column: "fileStorageModuleFileId",
              method: "inArray",
              value: ids,
            },
            {
              column: "variant",
              method: "inArray",
              value: ["receipt-default", "receipt-private"],
            },
          ],
        },
      },
    });
    return new Set(links.map((link) => link.fileStorageModuleFileId));
  }

  private async requiresAcceptance(orderId: string) {
    const lines = await this.order.module.ordersToProducts.find({
      params: {
        filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
      },
    });
    const offerIds = lines.flatMap((line) =>
      line.offerId && !line.parentLineId ? [line.offerId] : [],
    );
    if (!offerIds.length) {
      return false;
    }
    const offers = await this.order.module.storesToProducts.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: offerIds }],
        },
      },
    });
    for (const offer of offers) {
      if (offerUsesOrderDiscussion(offer.settings)) {
        return true;
      }
      if (
        offer.settings?.standalone &&
        (await this.order.module.storesToProducts.workTariff(offer.id))
      ) {
        return true;
      }
    }
    return false;
  }

  read(input: IOrderWorkScope) {
    return this.require(input);
  }

  async resultPriceForOrder(orderId: string) {
    const record = await this.order.repository.fulfillmentForOrder(orderId);
    if (
      record?.workPricing?.mode === "fixed-result" &&
      (record.state === "awaiting-payment" || record.paid)
    ) {
      const { currencyId, price } = record.workPricing;
      return { currencyId, price };
    }
    const fileId = record?.paid?.fileId ?? record?.acceptedFileId;
    if (
      record?.kind !== "individual-service" ||
      isMeteredPaymentMode(record.paymentMode) ||
      !fileId
    ) {
      return null;
    }
    const { currencyId, price } = this.file(record, fileId);
    return { currencyId, price };
  }

  async invalidateCartResults(orderId: string) {
    return this.withOrderLock(orderId, async () => {
      const record = await this.order.repository.fulfillmentForOrder(orderId);
      if (
        record?.kind !== "individual-service" ||
        record.state === "canceled" ||
        record.paid ||
        !record.files.length
      ) {
        return;
      }
      await this.order.repository.patchFulfillment(record.orderId, {
        acceptedFileId: null,
        state: "awaiting-result",
        files: record.files.map((file) => ({
          ...file,
          invalidatedByCartEdit: true,
        })),
      });
    });
  }

  async assertResultQuantitySnapshot(orderId: string, file: IOrderWorkFile) {
    if (file.invalidatedByCartEdit) {
      throw new Error(
        "Conflict error. The cart changed. A new result is required",
      );
    }
    const lines = await this.order.module.ordersToProducts.find({
      params: {
        filters: {
          and: [{ column: "orderId", method: "eq", value: orderId }],
        },
      },
    });
    for (const line of lines.filter((entry) => !entry.parentLineId)) {
      const product = await this.order.module.product.findById({
        id: line.productId,
      });
      if (!product?.singleUnitPerOrder) {
        continue;
      }
      assertSingleUnitPerOrder(product, line.quantity);
      const quoted = file.purchaseQuote?.lines.find(
        (entry) => entry.id === line.id && !entry.parentLineId,
      );
      if (
        quoted?.quantity !== line.quantity ||
        quoted.offerId !== line.offerId
      ) {
        throw new Error(
          "Conflict error. This result used different order quantities. A new result is required",
        );
      }
    }
  }

  async transferCustomer(input: IOrderWorkScope & { nextCustomerId: string }) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const record = await this.require(input);
      const order = await this.order.findById({ id: record.orderId });
      if (
        !order ||
        order.type !== "cart" ||
        order.status !== "new" ||
        record.paid
      ) {
        throw new Error(
          "Conflict error. Only an unpaid draft can change customer",
        );
      }
      return this.order.repository.patchFulfillment(record.orderId, {
        customerId: input.nextCustomerId,
      });
    });
  }

  async publishResult(input: IPublishOrderWorkResult) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const record = await this.require(input);
      const price = moneyFromMinorUnits(moneyMinorUnits(input.price)).toFixed(
        8,
      );
      const workPricing = record.workPricing;
      const fixedResult = workPricing?.mode === "fixed-result";
      const purchaseQuote = fixedResult
        ? record.workPurchaseQuote
        : input.purchaseQuote;

      const originalDigest = contentHash(input.original.bytes);
      const previewDigest = contentHash(input.preview.bytes);
      if (originalDigest === previewDigest) {
        throw new Error(
          "Validation error. The original and preview must contain different bytes",
        );
      }
      const digest = requestHash({
        currencyId: input.currencyId,
        price,
        actorId: input.actorId,
        originalDigest,
        previewDigest,
        originalName: input.original.name,
        previewName: input.preview.name,
        originalMime: input.original.mimeType,
        previewMime: input.preview.mimeType,
      });
      const previous = record.files.find(
        (file) => file.operationKey === input.operationKey,
      );
      if (previous) {
        const priced = JSON.parse(
          JSON.stringify({
            priceBasis: input.priceBasis,
            purchaseQuote,
          }),
        );
        if (
          previous.operationDigest !== digest ||
          !isDeepStrictEqual(previous.priceBasis, priced.priceBasis) ||
          !isDeepStrictEqual(previous.purchaseQuote, priced.purchaseQuote)
        ) {
          throw new Error(
            "Conflict error. Result operation already belongs to different content",
          );
        }
        return previous;
      }
      if (
        record.kind !== "individual-service" ||
        record.state === "canceled" ||
        record.state === "completed" ||
        (fixedResult && record.state === "awaiting-payment") ||
        record.paid ||
        record.acceptedFileId
      ) {
        throw new Error(
          "Conflict error. This order cannot accept another result file",
        );
      }
      if (
        workPricing &&
        (input.currencyId !== workPricing.currencyId ||
          (fixedResult && !new Decimal(price).equals(workPricing.price)))
      ) {
        throw new Error(
          "Conflict error. The result price does not match the order's payment terms",
        );
      }
      if (
        isMeteredPaymentMode(record.paymentMode) !==
        isMeteredPaymentMode(input.priceBasis?.kind)
      ) {
        throw new Error(
          "Conflict error. The result price does not match the order's payment terms",
        );
      }
      if (isMeteredPaymentMode(record.paymentMode)) {
        if (Number(price) !== 0) {
          throw new Error(
            "Validation error. A result covered by work charges must have a zero checkout price",
          );
        }
        const latest = record.files.at(-1);
        if (
          latest &&
          !latest.invalidatedByCartEdit &&
          !record.decisions.some(
            (decision) =>
              decision.fileId === latest.id && decision.kind === "declined",
          )
        ) {
          throw new Error(
            "Conflict error. The current draft is still awaiting a decision",
          );
        }
      }
      if (purchaseQuote) {
        const total = purchaseQuote.charges.reduce(
          (sum, charge) => sum + moneyMinorUnits(charge.amount),
          0n,
        );
        if (total !== moneyMinorUnits(price)) {
          throw new Error(
            "Validation error. Quoted charges must match the result price",
          );
        }
      }

      const currency = await this.order.modules.billing.currency.findById({
        id: input.currencyId,
      });
      if (!currency) {
        throw new Error("Not Found error. Result currency does not exist");
      }
      const order = await this.order.findById({ id: input.orderId });
      if (!order) {
        throw new Error("Conflict error. This order has been removed");
      }

      const files = this.order.modules.fileStorage.file.privateContent;
      const original = await files.writeAttachment(input.original);
      const preview = await files.writeAttachment(input.preview);
      for (const [fileId, variant] of [
        [preview.id, "result-preview"],
        [original.id, "result-original"],
      ]) {
        await this.order.module.ordersToFileStorageModuleFiles.create({
          data: {
            orderId: record.orderId,
            fileStorageModuleFileId: fileId,
            variant,
          },
        });
      }
      const file: IOrderWorkFile = {
        id: preview.id,
        actorId: input.actorId,
        operationKey: input.operationKey,
        operationDigest: digest,
        createdAt: new Date().toISOString(),
        originalFileId: original.id,
        previewFileId: preview.id,
        previewMimeType: preview.mimeType,
        previewName: input.preview.name,
        originalName: input.original.name,
        originalMimeType: original.mimeType,
        currencyId: input.currencyId,
        price,
        priceBasis: input.priceBasis,
        purchaseQuote,
      };
      await this.order.repository.patchFulfillment(record.orderId, {
        ...(record.state === "in-progress" && {
          state: "awaiting-result" as const,
        }),
        files: [...record.files, file],
      });
      return file;
    });
  }

  private async decide(
    input: IDecideOrderWorkResult,
    kind: "accepted" | "declined",
    reason?: string,
  ) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const record = await this.require(input);
      const file = this.file(record, input.fileId);
      const prior = record.decisions.find(
        (decision) => decision.operationKey === input.operationKey,
      );
      if (prior) {
        if (
          prior.kind !== kind ||
          prior.fileId !== file.id ||
          prior.reason !== reason
        ) {
          throw new Error(
            "Conflict error. This response key belongs to a different decision",
          );
        }
        return record;
      }
      this.assertCurrentFile(record, file);
      if (record.acceptedFileId === file.id && kind === "accepted") {
        return record;
      }
      if (record.acceptedFileId) {
        throw new Error("Conflict error. This order file was already accepted");
      }
      const order = await this.order.findById({ id: input.orderId });
      if (
        !order ||
        record.paid ||
        !(
          ["new", "paying"].includes(order.status) ||
          (record.kind === "individual-service" &&
            order.type === "history" &&
            order.status === "delivering")
        )
      ) {
        throw new Error(
          "Conflict error. This order can no longer accept a result decision",
        );
      }

      if (kind === "accepted") {
        await this.assertResultQuantitySnapshot(input.orderId, file);
      }
      const acceptedFileId = kind === "accepted" ? file.id : null;
      let state: IWork["state"] = "awaiting-result";
      if (acceptedFileId) {
        const waitsForCompletion =
          record.workPricing?.mode === "fixed-result" ||
          isMeteredPaymentMode(record.paymentMode);
        state = waitsForCompletion ? "accepted" : "awaiting-payment";
      }

      return this.order.repository.patchFulfillment(record.orderId, {
        acceptedFileId,
        state,
        decisions: [
          ...record.decisions,
          {
            fileId: file.id,
            operationKey: input.operationKey,
            receivedAt: new Date().toISOString(),
            kind,
            reason,
          },
        ],
      });
    });
  }

  accept(input: IDecideOrderWorkResult) {
    return this.decide(input, "accepted");
  }

  decline(input: IDeclineOrderWorkResult) {
    const reason = input.reason.trim();
    if (!reason || reason.length > 4000) {
      throw new Error(
        "Validation error. Give a reason for declining this result",
      );
    }
    return this.decide(input, "declined", reason);
  }

  async acceptedCheckout(input: {
    orderId: string;
    customerId: string;
    lines: Array<{
      id: string;
      offerId: string | null;
      quantity: number;
      parentLineId?: string | null;
    }>;
  }): Promise<IAcceptedOrderWorkCheckout | null> {
    const record = await this.order.repository.fulfillmentForOrder(
      input.orderId,
    );
    if (record?.kind !== "individual-service") {
      return null;
    }
    if (isMeteredPaymentMode(record.paymentMode)) {
      throw new Error(
        "Conflict error. This order is covered by metered work charges",
      );
    }
    if (
      record.customerId !== input.customerId ||
      record.paid ||
      record.state === "canceled"
    ) {
      throw new Error(
        "Conflict error. This work order cannot be checked out by the current customer",
      );
    }
    const fixedResult =
      record.workPricing?.mode === "fixed-result"
        ? record.workPricing
        : undefined;
    if (fixedResult && record.state !== "awaiting-payment") {
      throw new Error("Conflict error. The fixed work is not complete");
    }
    if (
      !record.acceptedFileId &&
      !(
        fixedResult &&
        !record.files.length &&
        record.state === "awaiting-payment"
      )
    ) {
      throw new Error("Conflict error. Accept a result file before checkout");
    }

    const file = record.acceptedFileId
      ? this.file(record, record.acceptedFileId)
      : undefined;
    const purchaseQuote = fixedResult
      ? record.workPurchaseQuote
      : file?.purchaseQuote;
    const terms = fixedResult ?? file;
    if (!terms || (fixedResult && !purchaseQuote)) {
      throw new Error(
        "Conflict error. The fixed result has no accepted order quote",
      );
    }
    const savedLines = purchaseQuote?.lines;
    if (
      savedLines &&
      (savedLines.length !== input.lines.length ||
        !savedLines.every((line: IOrderWorkOrderLine) =>
          input.lines.some(
            (current) =>
              current.id === line.id &&
              current.offerId === line.offerId &&
              current.quantity === line.quantity &&
              (current.parentLineId ?? null) === line.parentLineId,
          ),
        ))
    ) {
      throw new Error(
        "Conflict error. Order lines differ from the accepted result",
      );
    }
    return {
      checkout: {
        orderId: record.orderId,
        customerId: record.customerId,
        taskId: record.taskId,
        storeId: record.storeId,
        fileId: file?.id ?? null,
        price: terms.price,
        currencyId: terms.currencyId,
      },
      purchaseQuote,
    };
  }

  async checkout(input: {
    orderId: string;
    customerId: string;
    price: number;
    currencyId: string;
  }) {
    return this.walletCheckout({
      ...input,
      price: moneyFromMinorUnits(moneyMinorUnits(input.price)).toFixed(8),
    });
  }

  async walletCheckout(input: {
    orderId: string;
    customerId: string;
    price: string;
    currencyId: string;
  }) {
    const record = await this.order.repository.fulfillmentForOrder(
      input.orderId,
    );
    if (!record) {
      if (await this.requiresAcceptance(input.orderId)) {
        throw new Error(
          "Conflict error. This offer requires a result accepted before checkout",
        );
      }
      return null;
    }
    if (
      record.customerId !== input.customerId ||
      record.paid ||
      record.state === "canceled"
    ) {
      throw new Error(
        "Conflict error. This work order cannot be checked out by the current customer",
      );
    }

    if (record.kind === "individual-service") {
      throw new Error(
        "Conflict error. Checkout requires an accepted result snapshot",
      );
    }

    const price = input.price;
    return {
      orderId: input.orderId,
      customerId: record.customerId,
      taskId: record.taskId,
      storeId: record.storeId,
      fileId: null,
      price,
      currencyId: input.currencyId,
    } satisfies IOrderWorkCheckout;
  }

  async confirmPayment(orderId: string) {
    const record = await this.order.repository.fulfillmentForOrder(orderId);
    if (!record || record.paid) {
      return record?.paid;
    }
    const links = await this.order.ordersToBillingModulePaymentIntents.find({
      params: {
        filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
      },
    });
    for (const id of new Set(
      links.map((link) => link.billingModulePaymentIntentId),
    )) {
      const payment = await this.settlement(record, id);
      if (payment) {
        await this.order.repository.patchFulfillment(record.orderId, {
          paid: payment,
          state: record.state === "canceled" ? "canceled" : "paid",
        });
        return payment;
      }
    }

    throw new Error(
      "Conflict error. The confirmed payment does not match an authorized order attempt",
    );
  }

  private async settlement(
    work: IWork,
    paymentIntentId: string,
    expectedInvoiceId?: string,
  ): Promise<IOrderWorkPayment | null> {
    const intent = await this.order.paymentIntent.findById({
      id: paymentIntentId,
    });
    if (
      !intent ||
      intent.status !== "succeeded" ||
      !intent.checkoutCurrencyId
    ) {
      return null;
    }
    const metadata = intent.checkoutMetadata as {
      ecommerceModule?: {
        orders?: Array<{ id: string; orderWork?: IOrderWorkCheckout }>;
      };
    } | null;
    const orders = metadata?.ecommerceModule?.orders ?? [];
    const stored = orders.find((entry) => entry.id === work.orderId)?.orderWork;
    let snapshot: IOrderWorkCheckout | undefined;
    if (stored) {
      const { resultVersionId, ...fields } = stored as IOrderWorkCheckout & {
        resultVersionId?: string | null;
      };
      const reference = fields.fileId ?? resultVersionId;
      snapshot = {
        ...fields,
        fileId: reference ? this.file(work, reference).id : null,
      };
    }
    if (
      !snapshot ||
      snapshot.currencyId !== intent.checkoutCurrencyId ||
      orders.length !== 1 ||
      moneyMinorUnits(intent.amount) !== moneyMinorUnits(snapshot.price)
    ) {
      return null;
    }
    this.verifyScope(work, snapshot);

    if (snapshot.fileId) {
      const file = this.file(work, snapshot.fileId);
      if (
        moneyMinorUnits(file.price) !== moneyMinorUnits(snapshot.price) ||
        file.currencyId !== snapshot.currencyId
      ) {
        return null;
      }
    } else if (work.kind === "individual-service") {
      const pricing = work.workPricing;
      if (
        pricing?.mode !== "fixed-result" ||
        work.files.length ||
        pricing.currencyId !== snapshot.currencyId ||
        moneyMinorUnits(pricing.price) !== moneyMinorUnits(snapshot.price)
      ) {
        return null;
      }
    }

    const invoiceLinks =
      await this.order.paymentIntent.module.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              {
                column: "paymentIntentId",
                method: "eq",
                value: paymentIntentId,
              },
            ],
          },
        },
      });
    if (!invoiceLinks.length) {
      return null;
    }
    const invoices = await this.order.paymentIntent.module.invoice.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: invoiceLinks.map((link) => link.invoiceId),
            },
          ],
        },
      },
    });
    const eligible = invoices.filter(
      (entry) =>
        entry.status === "paid" &&
        moneyMinorUnits(entry.amount) === moneyMinorUnits(intent.amount) &&
        (!expectedInvoiceId || entry.id === expectedInvoiceId),
    );
    if (eligible.length !== 1) {
      return null;
    }
    const [invoice] = eligible;

    return {
      ...snapshot,
      id: work.paid?.id ?? randomUUID(),
      paidAt: work.paid?.paidAt ?? new Date().toISOString(),
      invoiceId: invoice.id,
      paymentIntentId,
    };
  }

  async publishPaymentEvents(channelId: string, limit = 50) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
      throw new Error("Validation error. Invalid order payment outbox limit");
    }
    for (const { orderId } of await this.order.repository.missingPayments(
      limit,
    )) {
      try {
        await this.order.repository.withLifecycleLock(orderId, () =>
          this.confirmPayment(orderId),
        );
      } catch {
        logger.warn({
          event: "ecommerce.order-work.payment-repair-failed",
          orderId,
        });
      }
    }
    const queue = this.order.modules.broadcast.channel.queue;
    const records = await this.order.repository.undeliveredPayments(limit);
    let count = 0;
    for (const work of records) {
      if (!work.paid) {
        continue;
      }
      await queue.publish({
        channelId,
        key: `order-work-payment:${work.paid.id}`,
        payload: JSON.stringify(work.paid),
      });
      await this.order.repository.patchFulfillment(work.orderId, {
        paidDispatchedAt: new Date().toISOString(),
      });
      count += 1;
    }
    return count;
  }

  private async verifiedPayment(work: IWork, eventId: string) {
    if (!work.paid || work.paid.id !== eventId) {
      throw new Error("Conflict error. The order payment is not confirmed");
    }
    if (work.paid.transactionId) {
      const record = await this.order.modules.billing.transaction.findById({
        id: work.paid.transactionId,
      });
      const terms = (
        await this.order.walletSettlement.acceptedForReceipts([
          work.paid.transactionId,
        ])
      ).get(work.paid.transactionId);
      if (
        record?.state !== "posted" ||
        record.operationType !== "checkout" ||
        terms?.orderId !== work.orderId ||
        record.currencyId !== work.paid.currencyId ||
        !new Decimal(terms.amount).eq(work.paid.price)
      ) {
        throw new Error(
          "Conflict error. Wallet receipt no longer matches the order",
        );
      }
      return work.paid;
    }
    if (!work.paid.paymentIntentId) {
      throw new Error("Conflict error. Payment intent missing");
    }
    const paid = await this.settlement(
      work,
      work.paid.paymentIntentId,
      work.paid.invoiceId,
    );
    if (
      !paid ||
      paid.invoiceId !== work.paid.invoiceId ||
      paid.fileId !== work.paid.fileId
    ) {
      throw new Error(
        "Conflict error. Payment no longer matches its order snapshot",
      );
    }
    return paid;
  }

  async issueReceipt(
    input: IOrderWorkScope & { eventId: string },
    grant: (payment: IOrderWorkPayment, ids: string[]) => Promise<void>,
    receipt: (
      payment: IOrderWorkPayment,
    ) => Promise<{ name: string; mimeType: string; bytes: Uint8Array }> = (
      payment,
    ) => this.order.receipts.forPayment(payment),
  ) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      if (work.paid?.id === input.eventId && work.receiptFileId) {
        return work;
      }
      const paid = await this.verifiedPayment(work, input.eventId);
      const document = await receipt(paid);
      const stored =
        await this.order.modules.fileStorage.file.privateContent.write(
          document,
        );
      await grant(paid, [stored.id]);
      return this.order.repository.patchFulfillment(input.orderId, {
        receiptFileId: stored.id,
        ...(!paid.fileId && { deliveredAt: new Date().toISOString() }),
      });
    });
  }

  async releasePaidFile(
    input: IOrderWorkScope & { eventId: string; fileId: string },
    grant: (payment: IOrderWorkPayment, ids: string[]) => Promise<void>,
  ) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      const paid = await this.verifiedPayment(work, input.eventId);
      if (
        paid.fileId !== input.fileId ||
        work.acceptedFileId !== input.fileId
      ) {
        throw new Error(
          "Conflict error. This file was not accepted and paid for in this order",
        );
      }
      const file = this.file(work, input.fileId);
      if (work.deliveredAt && work.resultFileId === file.originalFileId) {
        return file;
      }
      if (work.state === "canceled") {
        throw new Error("Conflict error. This order was canceled");
      }
      await grant(paid, [file.originalFileId]);
      await this.order.update({
        id: input.orderId,
        data: { status: "delivered" },
      });
      await this.order.repository.patchFulfillment(input.orderId, {
        resultFileId: file.originalFileId,
        deliveredAt: new Date().toISOString(),
        state: "delivered",
      });
      return file;
    });
  }

  async releaseIncludedFile(
    input: IOrderWorkScope & { fileId: string },
    grant: (scope: IOrderWorkScope, ids: string[]) => Promise<void>,
  ) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      if (
        !isMeteredPaymentMode(work.paymentMode) ||
        work.acceptedFileId !== input.fileId ||
        !["accepted", "delivered"].includes(work.state)
      ) {
        throw new Error(
          "Conflict error. The order has no accepted file paid for by usage",
        );
      }
      const file = this.file(work, input.fileId);
      if (work.deliveredAt && work.resultFileId === file.originalFileId) {
        return work;
      }
      await grant(input, [file.originalFileId]);
      await this.order.update({
        id: input.orderId,
        data: { status: "delivered" },
      });
      return this.order.repository.patchFulfillment(input.orderId, {
        resultFileId: file.originalFileId,
        deliveredAt: new Date().toISOString(),
        state: "delivered",
      });
    });
  }

  async fulfill(input: IOrderPhysicalEvidence) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const work = await this.require(input);
      const previous = work.fulfillment.find(
        (event) => event.operationKey === input.operationKey,
      );
      if (previous) {
        if (
          previous.stage !== input.stage ||
          previous.actorId !== input.actorId ||
          previous.trackingNumber !== input.trackingNumber ||
          previous.carrierEvidenceId !== input.carrierEvidenceId
        ) {
          throw new Error(
            "Conflict error. Fulfillment operation already belongs to a different event",
          );
        }
        return previous;
      }
      if (work.state === "canceled") {
        throw new Error("Conflict error. This order was canceled");
      }
      if (work.kind !== "physical-order" || !work.paid) {
        throw new Error(
          "Conflict error. Physical fulfillment requires a paid physical order",
        );
      }
      if (input.stage === "preparing" && work.state !== "paid") {
        throw new Error("Conflict error. The order is not ready to prepare");
      }
      if (
        input.stage === "in-transit" &&
        (work.state !== "preparing" || !input.trackingNumber?.trim())
      ) {
        throw new Error(
          "Conflict error. Shipment requires a prepared order and tracking number",
        );
      }
      if (
        input.stage === "delivered" &&
        (work.state !== "in-transit" || !input.carrierEvidenceId?.trim())
      ) {
        throw new Error(
          "Conflict error. Delivery requires carrier confirmation for a shipped order",
        );
      }
      const event = {
        id: randomUUID(),
        operationKey: input.operationKey,
        actorId: input.actorId,
        createdAt: new Date().toISOString(),
        stage: input.stage,
        trackingNumber: input.trackingNumber,
        carrierEvidenceId: input.carrierEvidenceId,
      };
      const status = {
        preparing: "packaging",
        "in-transit": "delivering",
        delivered: "delivered",
      }[input.stage];
      await this.order.update({ id: work.orderId, data: { status } });
      await this.order.repository.patchFulfillment(work.orderId, {
        state: input.stage,
        fulfillment: [...work.fulfillment, event],
      });
      return event;
    });
  }
}
