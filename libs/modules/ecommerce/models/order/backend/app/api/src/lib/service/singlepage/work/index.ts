import Decimal from "decimal.js";
import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  logger,
  moneyFromMinorUnits,
  moneyMinorUnits,
} from "@sps/backend-utils";
import { isLegacyOrderReceipt } from "@sps/file-storage/models/file/sdk/model";
import { offerUsesOrderDiscussion } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type {
  IOrderWork as IWork,
  IOrderPhysicalEvidence,
  IOrderWorkInvoiceCheckout,
  IOrderWorkCheckout,
  IOrderWorkOrderLine,
  IOrderWorkPayment,
  IOrderWorkPurchaseQuote,
  IOrderWorkScope,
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

  tariff(work?: Pick<IWork, "workPricing"> | null) {
    return work?.workPricing?.mode === "metered" ? work.workPricing : undefined;
  }

  private withPricing(work: IWork, workPricing: IWork["workPricing"]): IWork {
    const paymentMode =
      workPricing?.mode === "metered" ? workPricing.mode : undefined;
    return { ...work, paymentMode, workPricing };
  }

  private async pricedWork(work: IWork): Promise<IWork> {
    if (work.paid && work.kind === "individual-service") {
      return this.withPricing(work, {
        mode: "fixed-result",
        currencyId: work.paid.currencyId,
        price: work.paid.price,
      });
    }
    if (work.resultInvoice) {
      const invoice = await this.order.modules.billing.invoice.findById({
        id: work.resultInvoice.id,
      });
      if (!invoice || invoice.variant !== "service-result") {
        throw new Error(
          "Conflict error. The issued service invoice is unavailable",
        );
      }
      return this.withPricing(work, {
        mode: "fixed-result",
        currencyId: work.resultInvoice.currencyId,
        price: new Decimal(invoice.amount).toFixed(),
      });
    }
    const { workPricing } = await this.currentPricing(work);
    return this.withPricing(work, workPricing);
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
    return this.pricedWork(record);
  }

  private file(record: IWork, fileId: string) {
    const file = record.files.find((candidate) => candidate.id === fileId);
    if (!file) {
      throw new Error(
        "Not Found error. Result file does not belong to the order",
      );
    }
    return file;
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
        if (previous.kind !== input.kind) {
          throw new Error(
            "Conflict error. Another work type is active for the order",
          );
        }
        return this.pricedWork(previous);
      }
      if (order.status !== "new" || order.type !== "cart") {
        throw new Error(
          "Conflict error. Work can be registered only on a new draft order",
        );
      }

      const { workPricing } = await this.currentPricing(input);
      const now = new Date().toISOString();
      let state: IWork["state"] = "awaiting-payment";
      if (input.kind === "individual-service") {
        state =
          workPricing?.mode === "metered" ? "in-progress" : "awaiting-result";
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
        fulfillment: [],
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
        state,
      };
      const saved = await this.order.repository.saveFulfillment(
        input.orderId,
        record,
      );
      return this.withPricing(saved, workPricing);
    });
  }

  async currentPricing(
    input: Pick<IRegisterOrderWork, "orderId" | "storeId" | "kind" | "offerId">,
    withQuote = false,
  ): Promise<{
    workPricing?: IWork["workPricing"];
    workPurchaseQuote?: IOrderWorkPurchaseQuote;
  }> {
    if (input.kind !== "individual-service") {
      return {};
    }
    const offers = this.order.module.storesToProducts;
    const lines = await this.order.module.ordersToProducts.findSelection({
      params: {
        filters: {
          and: [{ column: "orderId", method: "eq", value: input.orderId }],
        },
      },
    });
    const primary = lines.filter(({ parentLineId }) => !parentLineId);
    const line = primary[0];
    if (
      primary.length !== 1 ||
      !line?.offerId ||
      (input.offerId && line.offerId !== input.offerId)
    ) {
      throw new Error(
        "Conflict error. The order needs one primary service offer",
      );
    }
    const [offer, workPricing] = await Promise.all([
      offers.findById({ id: line.offerId }),
      offers.workPricing(line.offerId),
    ]);
    if (
      offer?.storeId !== input.storeId ||
      offer.productId !== line.productId ||
      !workPricing
    ) {
      throw new Error(
        "Conflict error. The service offer is unavailable for this order",
      );
    }
    if (!withQuote || workPricing.mode !== "fixed-result") {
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

  async requestFixedResultPayment(input: IOrderWorkScope & { fileId: string }) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      const file = work.files.at(-1);
      if (
        work.paid ||
        work.state === "completed" ||
        work.state === "canceled"
      ) {
        throw new Error(
          "Conflict error. The service order cannot request payment",
        );
      }
      if (
        work.kind !== "individual-service" ||
        work.workPricing?.mode !== "fixed-result" ||
        !file ||
        file.id !== input.fileId ||
        file.invalidatedByCartEdit
      ) {
        throw new Error(
          "Conflict error. A fixed-price order requires a published draft",
        );
      }
      if (work.resultInvoice) return work.resultInvoice.id;
      const { workPricing, workPurchaseQuote } = await this.currentPricing(
        work,
        true,
      );
      if (workPricing?.mode !== "fixed-result" || !workPurchaseQuote) {
        throw new Error(
          "Conflict error. The invoice requires a fixed-price service offer",
        );
      }
      const invoice =
        await this.order.modules.billing.invoice.issueServiceInvoice(
          workPricing.price,
        );
      await this.order.repository.patchFulfillment(input.orderId, {
        state: "awaiting-payment",
        resultInvoice: {
          id: invoice.id,
          currencyId: workPricing.currencyId,
          purchaseQuote: workPurchaseQuote,
        },
      });
      return invoice.id;
    });
  }

  private canCompleteService(work: IWork) {
    return (
      work.kind === "individual-service" &&
      work.state !== "canceled" &&
      (work.state === "completed" ||
        Boolean(work.paid) ||
        isMeteredPaymentMode(work.paymentMode))
    );
  }

  async readyToCompleteService(input: IOrderWorkScope) {
    return this.canCompleteService(await this.require(input));
  }

  async completeService(input: IOrderWorkScope) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      if (work.kind !== "individual-service" || work.state === "completed")
        return;
      if (!this.canCompleteService(work)) {
        throw new Error(
          "Conflict error. The service order cannot complete before payment",
        );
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

  statesForCustomer(customerId: string, orderIds: string[]) {
    return this.order.repository.fulfillmentStatesForCustomer(
      customerId,
      orderIds,
    );
  }

  async findByOrder(orderId: string) {
    const work = await this.order.repository.fulfillmentForOrder(orderId);
    return work ? this.pricedWork(work) : undefined;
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

  private async requiresServiceInvoice(orderId: string) {
    const lines = await this.order.module.ordersToProducts.findSelection({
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
    const record = await this.findByOrder(orderId);
    if (
      record?.workPricing?.mode === "fixed-result" &&
      (record.state === "awaiting-payment" || record.paid)
    ) {
      const { currencyId, price } = record.workPricing;
      return { currencyId, price };
    }
    return null;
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
        state: "awaiting-result",
        files: record.files.map((file) => ({
          ...file,
          invalidatedByCartEdit: true,
        })),
      });
    });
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
      const metered = isMeteredPaymentMode(record.paymentMode);
      const originalDigest = contentHash(input.original.bytes);
      const previewDigest = contentHash(input.preview.bytes);
      if (originalDigest === previewDigest) {
        throw new Error(
          "Validation error. The original and preview must contain different bytes",
        );
      }
      const digest = requestHash({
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
        if (previous.operationDigest !== digest) {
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
        (record.state === "awaiting-payment" && !record.resultInvoice)
      ) {
        throw new Error(
          "Conflict error. This order cannot accept another result file",
        );
      }
      if (metered && !new Decimal(price).isZero()) {
        throw new Error(
          "Validation error. Metered work already includes this file",
        );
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

      // The invoice fixes the price, but wallet consent covers only the previous file.
      if (
        record.state === "awaiting-payment" &&
        record.resultInvoice &&
        !record.paid
      ) {
        await this.order.walletSettlement.cancelPrepared(record.orderId);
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

  async invoiceCheckout(input: {
    orderId: string;
    customerId: string;
    lines: Array<{
      id: string;
      offerId: string | null;
      quantity: number;
      parentLineId?: string | null;
    }>;
  }): Promise<IOrderWorkInvoiceCheckout | null> {
    const record = await this.order.repository.fulfillmentForOrder(
      input.orderId,
    );
    if (record?.kind !== "individual-service") {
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
    const file = record.files.at(-1);
    if (
      record.state !== "awaiting-payment" ||
      !file ||
      file.invalidatedByCartEdit
    ) {
      throw new Error(
        "Conflict error. Checkout requires the draft from the invoice stage",
      );
    }
    const issued = record.resultInvoice;
    const invoice =
      issued &&
      (await this.order.modules.billing.invoice.findById({ id: issued.id }));
    if (
      !issued ||
      !invoice ||
      invoice.variant !== "service-result" ||
      !["draft", "open"].includes(invoice.status)
    ) {
      throw new Error("Conflict error. The order has no payable invoice");
    }
    const purchaseQuote = issued.purchaseQuote;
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
        "Conflict error. Order lines differ from the issued service invoice",
      );
    }
    return {
      checkout: {
        orderId: record.orderId,
        customerId: record.customerId,
        taskId: record.taskId,
        storeId: record.storeId,
        fileId: file?.id ?? null,
        price: new Decimal(invoice.amount).toFixed(),
        currencyId: issued.currencyId,
        invoiceId: invoice.id,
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
      if (await this.requiresServiceInvoice(input.orderId)) {
        throw new Error(
          "Conflict error. This service requires an invoice from its draft stage",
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
        "Conflict error. Use the invoice issued by the service's draft stage",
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
    const links =
      await this.order.ordersToBillingModulePaymentIntents.findSelection({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: orderId }],
          },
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
    const snapshot = orders.find(
      (entry) => entry.id === work.orderId,
    )?.orderWork;
    if (
      !snapshot ||
      snapshot.currencyId !== intent.checkoutCurrencyId ||
      orders.length !== 1 ||
      moneyMinorUnits(intent.amount) !== moneyMinorUnits(snapshot.price)
    ) {
      return null;
    }
    this.verifyScope(work, snapshot);

    if (work.kind === "individual-service") {
      const file = work.files.find((entry) => entry.id === snapshot.fileId);
      if (
        !file ||
        file.invalidatedByCartEdit ||
        !work.resultInvoice ||
        snapshot.invoiceId !== work.resultInvoice.id
      )
        return null;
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
        (!work.resultInvoice || entry.id === work.resultInvoice.id) &&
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
      const record =
        await this.order.modules.billing.transaction.findByIdReceipt({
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
      if (work.kind === "individual-service") {
        const issuedId = work.resultInvoice?.id;
        const invoice =
          issuedId &&
          (await this.order.modules.billing.invoice.findById({ id: issuedId }));
        const attempts =
          await this.order.ordersToBillingModulePaymentIntents.walletCheckouts({
            receiptIds: [work.paid.transactionId],
          });
        if (
          !invoice ||
          invoice.id !== work.paid.invoiceId ||
          invoice.provider !== "wallet" ||
          invoice.status !== "paid" ||
          !new Decimal(invoice.amount).eq(work.paid.price) ||
          !attempts.some(
            (attempt) =>
              attempt.terms.orderId === work.orderId &&
              attempt.invoiceId === invoice.id &&
              attempt.receiptId === work.paid?.transactionId,
          )
        ) {
          throw new Error(
            "Conflict error. The wallet settlement does not match the issued service invoice",
          );
        }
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

  async releaseOrderFile(
    input: IOrderWorkScope & { fileId: string },
    grant: (scope: IOrderWorkScope, ids: string[]) => Promise<void>,
  ) {
    return this.withOrderLock(input.orderId, async () => {
      const work = await this.require(input);
      const file = this.file(work, input.fileId);
      if (
        work.kind !== "individual-service" ||
        file.invalidatedByCartEdit ||
        work.state === "canceled"
      ) {
        throw new Error("Conflict error. This order file is unavailable");
      }
      if (!isMeteredPaymentMode(work.paymentMode)) {
        if (!work.paid)
          throw new Error("Conflict error. The order has not been paid");
        await this.verifiedPayment(work, work.paid.id);
        if (!file.releasedAt && work.files.at(-1)?.id !== file.id) {
          throw new Error("Conflict error. The draft has been superseded");
        }
      }
      await grant(work, [file.originalFileId]);
      const releasedAt = file.releasedAt ?? new Date().toISOString();
      const latest = work.files.at(-1)?.id === file.id;
      if (
        !file.releasedAt ||
        (latest && work.resultFileId !== file.originalFileId)
      ) {
        await this.order.repository.patchFulfillment(input.orderId, {
          files: work.files.map((entry) =>
            entry.id === file.id ? { ...entry, releasedAt } : entry,
          ),
          ...(latest && {
            resultFileId: file.originalFileId,
            deliveredAt: releasedAt,
          }),
        });
      }
      return file;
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
