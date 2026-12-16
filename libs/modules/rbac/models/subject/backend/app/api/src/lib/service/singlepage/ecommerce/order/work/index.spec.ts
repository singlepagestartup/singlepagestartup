import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service } from "./index";
import type { Service as Subject } from "../../../index";
import { Service as PersonalSources } from "../../../social-module/profile/knowledge/personal";

it("reads standard receipts from the private files linked to a solely owned order", async () => {
  const owners = jest.fn().mockResolvedValue([{ subjectId: "buyer" }]);
  const receipts = jest
    .fn()
    .mockResolvedValue([
      { fileStorageModuleFileId: "receipt" },
      { fileStorageModuleFileId: "missing" },
    ]);
  const withLifecycleLock = jest.fn();
  const hasGrant = jest.fn().mockResolvedValue(false);
  const file = {
    id: "receipt",
    privateDigest: "stored-digest",
    mimeType: "image/png",
    size: 7,
  };
  const metadataByIds = jest.fn().mockResolvedValue([file]);
  const findById = jest.fn(({ id }) =>
    Promise.resolve(id === file.id ? file : null),
  );
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(),
    protectedContent: { hasGrant },
    module: { subjectsToEcommerceModuleOrders: { find: owners } },
    modules: {
      ecommerce: {
        order: {
          work: { findByOrder: jest.fn().mockResolvedValue(null) },
          repository: { withLifecycleLock },
        },
        ordersToFileStorageModuleFiles: { find: receipts },
      },
      fileStorage: { file: { privateContent: { metadataByIds, findById } } },
    },
  } as unknown as Subject);

  await expect(service.publishedReceipts("buyer", "order")).resolves.toEqual([
    {
      id: "receipt",
      path: "/api/rbac/subjects/buyer/ecommerce-module/orders/order/work/artifacts/receipt",
    },
  ]);
  expect(metadataByIds).toHaveBeenCalledWith(["receipt", "missing"]);
  expect(receipts).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          { column: "orderId", method: "eq", value: "order" },
          { column: "variant", method: "eq", value: "receipt-private" },
        ],
      },
    },
  });
  await expect(
    service.artifact("buyer", "order", "receipt", "GET"),
  ).resolves.toEqual(file);
  await expect(
    service.artifact("buyer", "order", "missing", "HEAD"),
  ).rejects.toThrow("Order artifact does not exist");

  findById.mockClear();
  hasGrant.mockResolvedValue(true);
  await expect(
    service.publishedReceipts("another-buyer", "order"),
  ).resolves.toEqual([]);
  await expect(
    service.artifact("another-buyer", "order", "receipt", "GET"),
  ).rejects.toThrow("Order artifact does not exist");
  owners.mockResolvedValue([
    { subjectId: "buyer" },
    { subjectId: "another-buyer" },
  ]);
  await expect(service.publishedReceipts("buyer", "order")).resolves.toEqual(
    [],
  );
  await expect(
    service.artifact("buyer", "order", "receipt", "GET"),
  ).rejects.toThrow("Order artifact does not exist");
  expect(findById).not.toHaveBeenCalled();
  expect(hasGrant).not.toHaveBeenCalled();
  expect(withLifecycleLock).not.toHaveBeenCalled();
});

it("links both order result files to the assignee within the order transaction", async () => {
  const task = {
    orderId: "order",
    customerId: "buyer",
    assigneeKind: "ai",
    offerId: "offer",
    publicationId: "publication",
  };
  const input = {
    storeId: "store",
    taskId: "task",
    assigneeId: "assignee",
    assignmentRevision: 1,
    executionId: "attempt",
    original: {
      name: "original.txt",
      mimeType: "text/plain",
      bytes: Buffer.from("original"),
    },
    preview: {
      name: "preview.txt",
      mimeType: "text/plain",
      bytes: Buffer.from("preview"),
    },
  };
  const result = {
    id: "file",
    operationKey: "work-result:attempt",
    originalFileId: "original",
    previewFileId: "preview",
    price: "0",
    currencyId: "currency",
  };
  const pricing = { mode: "fixed-result", price: "25", currencyId: "currency" };
  const requestFixedResultPayment = jest.fn().mockResolvedValue("invoice");
  let locked = false;
  const read = jest
    .fn()
    .mockResolvedValueOnce({ files: [], workPricing: pricing })
    .mockResolvedValue({ files: [result], workPricing: pricing });
  const publishResult = jest.fn().mockResolvedValue(result);
  const createOwner = jest.fn(async (_input: unknown) => {
    expect(locked).toBe(true);
  });
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(),
    module: {
      subjectsToFileStorageModuleFiles: { create: createOwner },
    },
    modules: {
      crm: {
        task: {
          withWork: async (
            _: unknown,
            run: (input: {
              task: typeof task;
              stage: { id: string; invoiceAfterResult: boolean };
            }) => unknown,
          ) => run({ task, stage: { id: "stage", invoiceAfterResult: true } }),
        },
      },
      ecommerce: {
        order: {
          findByIdCartDetails: async () => ({
            billingModuleCurrencyId: "currency",
            lines: [{ id: "line", offerId: "offer", quantity: "1" }],
          }),
          work: {
            read,
            publishResult,
            requestFixedResultPayment,
            withOrderLock: async (_: string, run: () => Promise<unknown>) => {
              locked = true;
              try {
                return await run();
              } finally {
                locked = false;
              }
            },
          },
        },
        storesToProducts: {
          quote: async () => ({
            amount: "0",
            issues: [],
            charges: [],
            version: "quote-version",
          }),
        },
      },
    },
  } as unknown as Subject);

  await expect(service.publishResultFromRun(input)).resolves.toMatchObject({
    ...result,
    messageFileId: "preview",
  });
  await expect(service.publishResultFromRun(input)).resolves.toMatchObject({
    ...result,
    messageFileId: "preview",
  });
  expect(requestFixedResultPayment).toHaveBeenCalledWith(
    expect.objectContaining({ fileId: result.id, orderId: task.orderId }),
  );
  expect(createOwner.mock.calls).toEqual(
    ["original", "preview"].map((fileStorageModuleFileId) => [
      {
        data: {
          subjectId: input.assigneeId,
          fileStorageModuleFileId,
          variant: "owner",
        },
      },
    ]),
  );
});

it("routes an open renewal invoice to its buyer's existing order chat", async () => {
  const parent = { id: "first" };
  const renewal = { id: "renewal", subscriptionSourceOrderId: parent.id };
  const task = { id: "task", customerId: "buyer" };
  const invoice = {
    id: "open-invoice",
    status: "open",
    paymentUrl: "https://example.test/pay",
  };
  const findByIdExtended = jest.fn().mockResolvedValue({
    ...renewal,
    status: "paying",
    ordersToBillingModulePaymentIntents: [
      {
        billingModulePaymentIntent: {
          paymentIntentsToInvoices: [
            { invoice },
            { invoice: { ...invoice, status: "void", id: "void-invoice" } },
          ],
        },
      },
    ],
  });
  const postOrderNotice = jest.fn();
  const subject = {
    modules: {
      ecommerce: {
        order: {
          findById: jest.fn(({ id }) =>
            Promise.resolve(id === renewal.id ? renewal : parent),
          ),
          findByIdExtended,
          repository: { withLifecycleLock: jest.fn((_id, run) => run()) },
        },
      },
      crm: {
        task: {
          find: jest.fn(({ params }) =>
            Promise.resolve(
              params.filters.and.some(
                (filter: { column: string; value: string }) =>
                  filter.column === "orderId" && filter.value === parent.id,
              )
                ? [task]
                : [],
            ),
          ),
        },
      },
    },
    module: {
      subjectsToEcommerceModuleOrders: {
        find: jest.fn().mockResolvedValue([{ subjectId: "buyer" }]),
      },
    },
    customerWork: {
      workspaceChannel: jest.fn().mockResolvedValue({ threadId: "thread" }),
      postOrderNotice,
    },
  };
  const service = new Service(subject as unknown as Subject);
  await service.postRenewalInvoice(renewal.id, "another-customer");
  expect(postOrderNotice).not.toHaveBeenCalled();
  await service.postRenewalInvoice(renewal.id, task.customerId);
  await service.postRenewalInvoice(renewal.id, task.customerId);
  const expected = [
    task,
    expect.objectContaining({
      key: "order-renewal:open-invoice",
      interaction: {
        inline_keyboard: [[{ text: "Оплатить счёт", url: invoice.paymentUrl }]],
      },
    }),
  ];
  expect(postOrderNotice.mock.calls).toEqual([expected, expected]);
  findByIdExtended.mockResolvedValue({ ...renewal, status: "paid" });
  await service.postRenewalInvoice(renewal.id, task.customerId);
  expect(postOrderNotice).toHaveBeenCalledTimes(2);
});

it.each([
  ["source.zip", "application/octet-stream", false],
  ["report.pdf", "application/pdf", true],
] as const)(
  "exposes the reviewed %s through the buyer's formula-priced order only after release",
  async (name, mime, indexable) => {
    const preview = {
      id: "preview",
      name: "draft.txt",
      mimeType: "text/plain",
      bytes: Buffer.from("draft"),
    };
    const original = {
      id: "original",
      name,
      mimeType: mime,
      bytes: Buffer.from("result"),
    };
    const version = {
      id: "v2",
      previewFileId: preview.id,
      originalFileId: original.id,
      originalName: original.name,
      originalMimeType: original.mimeType,
    };
    const work = {
      kind: "individual-service",
      orderId: "order",
      taskId: "task",
      customerId: "buyer",
      storeId: "store",
      paymentMode: "metered",
      workTariff: {},
      state: "awaiting-result",
      files: [
        {
          ...version,
          id: "v1",
          previewFileId: "old-preview",
          originalFileId: "old-original",
        },
        version,
      ],
      resultFileId: null as string | null,
      deliveredAt: null as string | null,
    };
    const hasGrant = jest.fn(
      async (_id: string, path: string, _method: string) =>
        !path.includes("old-original"),
    );
    const read = jest.fn(async ({ id }: { id: string }) => {
      if (id === preview.id) {
        return preview;
      }
      if (id === original.id) {
        return original;
      }
      throw new Error("Unexpected artifact read");
    });
    const service = new Service({
      ecommerceModuleOrderAssertAccess: async () => undefined,
      protectedContent: { hasGrant },
      repository: {
        withSubjectLock: (_scope: unknown, run: () => unknown) => run(),
      },
      module: {
        subjectsToEcommerceModuleOrders: {
          find: async () => [{ subjectId: "buyer" }],
        },
      },
      modules: {
        fileStorage: { file: { privateContent: { findById: read } } },
        ecommerce: {
          order: {
            work: {
              tariff: EcommerceOrderWork.prototype.tariff,
              findByOrder: async () => work,
            },
          },
          ordersToFileStorageModuleFiles: { find: async () => [] },
        },
      },
    } as unknown as Subject);
    await expect(
      service.artifact("buyer", "order", preview.id, "GET"),
    ).resolves.toBe(preview);
    read.mockClear();
    await expect(
      service.artifact("buyer", "order", original.id, "GET"),
    ).rejects.toThrow("Order artifact does not exist");
    expect(read).not.toHaveBeenCalled();
    work.resultFileId = original.id;
    work.deliveredAt = new Date().toISOString();
    work.state = "delivered";
    for (const method of ["GET", "HEAD"] as const) {
      await expect(
        service.artifact("buyer", "order", original.id, method),
      ).resolves.toBe(original);
      expect(hasGrant).toHaveBeenLastCalledWith(
        "buyer",
        expect.stringContaining("/order/work/artifacts/original"),
        method,
      );
    }
    const profile = jest
      .spyOn(PersonalSources.prototype, "profileForOwner")
      .mockResolvedValue("profile");
    const source = jest
      .spyOn(PersonalSources.prototype, "orderArtifact")
      .mockResolvedValue(undefined);
    const save = jest
      .spyOn(PersonalSources.prototype, "saveOrderArtifact")
      .mockResolvedValue("knowledge-source");
    try {
      if (indexable) {
        await expect(
          service.profileKnowledgeResult("buyer", work as never),
        ).resolves.toMatchObject({
          id: original.id,
          versionId: version.id,
          name: original.name,
          mimeType: original.mimeType,
        });
        await expect(
          service.setArtifactKnowledge("buyer", "order", original.id, "POST"),
        ).resolves.toEqual({
          profileId: "profile",
          sourceId: "knowledge-source",
        });
      } else {
        await expect(
          service.profileKnowledgeResult("buyer", work as never),
        ).resolves.toBeUndefined();
        await expect(
          service.setArtifactKnowledge("buyer", "order", original.id, "POST"),
        ).rejects.toThrow("cannot be indexed");
      }
      read.mockClear();
      await expect(
        service.artifact("other", "order", original.id, "GET"),
      ).rejects.toThrow("Order artifact does not exist");
      await expect(
        service.artifact("buyer", "order", "old-original", "GET"),
      ).rejects.toThrow("Order artifact does not exist");
      hasGrant.mockResolvedValue(false);
      await expect(
        service.artifact("buyer", "order", original.id, "GET"),
      ).rejects.toThrow("Order artifact does not exist");
      expect(read).not.toHaveBeenCalled();
    } finally {
      save.mockRestore();
      source.mockRestore();
      profile.mockRestore();
    }
  },
);

it.each([
  {
    state: "paid",
    status: "active",
    outcome: null,
    deliver: true,
    paymentOnly: true,
  },
  {
    state: "paid",
    status: "active",
    outcome: null,
    deliver: true,
    paymentOnly: false,
  },
  { state: "canceled", status: "active", outcome: null, deliver: false },
  {
    state: "paid",
    status: "closed",
    outcome: "closed-without-result",
    deliver: false,
  },
])(
  "receipts a verified invoice across retries for $state work and a $status task with outcome $outcome (payment only: $paymentOnly)",
  async ({ state, status, outcome, deliver, paymentOnly }) => {
    const purchase = {
      orderId: "order",
      taskId: "task",
      customerId: "buyer",
      storeId: "shop",
    };
    const file = {
      id: "draft",
      originalFileId: "original",
      previewFileId: "preview",
    };
    const payment = {
      ...purchase,
      id: "event",
      fileId: "superseded-draft",
      invoiceId: "invoice",
    };
    const work = {
      ...purchase,
      kind: "individual-service",
      paid: payment,
      state,
      files: [{ ...file, id: "superseded-draft" }, file],
      fulfillment: [],
    };
    const task = {
      ...purchase,
      id: purchase.taskId,
      stageId: "invoice",
      assigneeKind: "ai",
      assigneeId: "designer",
      revision: 3,
      assignmentRevision: 1,
      status,
      outcome,
    };
    const posted = new Map<string, string>();
    const postOrderNotice = jest.fn(
      async (_: unknown, notice: { key: string; documentId: string }) => {
        posted.set(notice.key, notice.documentId);
      },
    );
    const queueSystemReply = jest
      .fn()
      .mockResolvedValueOnce({ id: "decision" })
      .mockResolvedValue(undefined);
    const releaseOrderFile = jest.fn().mockResolvedValue(file);
    const applyStageDecision = jest.fn(async () => {
      expect(posted.get("order-result:original")).toBe("original");
      task.status = "closed";
      return { applied: true, task };
    });
    const service = new Service({
      modules: {
        ecommerce: {
          order: {
            work: {
              findByOrder: async () => work,
              read: async () => work,
              releaseOrderFile,
              issueReceipt: async () => ({ ...work, receiptFileId: "receipt" }),
            },
          },
        },
        crm: {
          task: {
            withTask: async (_: unknown, run: (t: typeof task) => unknown) =>
              run(task),
            getFunnel: async () => ({
              definition: {
                stages: [
                  {
                    id: task.stageId,
                    output: "chat",
                    invoiceAfterResult: true,
                    evidenceInstruction: paymentOnly
                      ? undefined
                      : "Confirm receipt with the buyer",
                  },
                ],
              },
            }),
            queueSystemReply,
            applyStageDecision,
          },
        },
      },
      customerWork: {
        postOrderPayment: async () => "payment-notice",
        postOrderNotice,
        wakePendingWork: jest.fn(),
      },
    } as unknown as Subject);
    await expect(
      service.consumePayment({
        orderId: "order",
        eventId: "customer-said-paid",
      }),
    ).rejects.toThrow("payment event");
    expect(releaseOrderFile).not.toHaveBeenCalled();
    expect(applyStageDecision).not.toHaveBeenCalled();
    await service.consumePayment({ orderId: "order", eventId: payment.id });
    await service.consumePayment({ orderId: "order", eventId: payment.id });
    if (!paymentOnly) expect(applyStageDecision).not.toHaveBeenCalled();
    if (!deliver) {
      expect([...posted]).toEqual([["order-receipt:event", "receipt"]]);
      expect(releaseOrderFile).not.toHaveBeenCalled();
      expect(queueSystemReply).not.toHaveBeenCalled();
      return;
    }
    expect([...posted]).toEqual([
      ["order-result:original", "original"],
      ["order-receipt:event", "receipt"],
    ]);
    expect(releaseOrderFile).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileId: file.id }),
      expect.any(Function),
    );
    if (paymentOnly) {
      expect(applyStageDecision).toHaveBeenCalledTimes(1);
      expect(applyStageDecision).toHaveBeenCalledWith(
        expect.objectContaining({
          taskId: task.id,
          stageId: task.stageId,
          decision: "advance",
          assigneeId: task.assigneeId,
        }),
      );
      expect(queueSystemReply).not.toHaveBeenCalled();
      return;
    }
    expect(queueSystemReply).toHaveBeenLastCalledWith(task, {
      eventId: payment.id,
    });
  },
);
