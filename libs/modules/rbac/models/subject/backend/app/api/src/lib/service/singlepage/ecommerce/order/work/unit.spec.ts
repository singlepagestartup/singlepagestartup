import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service } from "./index";
import { Service as CreateKnowledge } from "./artifact/knowledge/create";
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
  const hasGrant = jest.fn().mockResolvedValue(false);
  const file = {
    id: "receipt",
    name: "receipt.txt",
    digest: "stored-digest",
    mimeType: "text/plain",
    size: 7,
    bytes: Buffer.from("receipt"),
  };
  const foreignFile = {
    ...file,
    id: "foreign-receipt",
    bytes: Buffer.from("foreign"),
  };
  const files = [file, foreignFile];
  const metadataByIds = async (ids: string[]) =>
    files
      .filter(({ id }) => ids.includes(id))
      .map(({ id, digest, mimeType, size }) => ({
        id,
        privateDigest: digest,
        mimeType,
        size,
      }));
  const findById = async ({ id }: { id: string }) =>
    files.find((entry) => entry.id === id) ?? null;
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(),
    protectedContent: { hasGrant },
    module: { subjectsToEcommerceModuleOrders: { find: owners } },
    modules: {
      ecommerce: {
        order: {
          work: { findByOrder: jest.fn().mockResolvedValue(null) },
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

  hasGrant.mockResolvedValue(true);
  await expect(
    service.artifact("buyer", "order", foreignFile.id, "GET"),
  ).rejects.toThrow("Order artifact does not exist");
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
  const owners: {
    subjectId: string;
    fileStorageModuleFileId: string;
    variant: string;
  }[] = [];
  const createOwner = async ({ data }: { data: (typeof owners)[number] }) => {
    expect(locked).toBe(true);
    owners.push(data);
  };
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
  expect(owners).toHaveLength(2);
  expect(owners).toEqual(
    expect.arrayContaining(
      [result.originalFileId, result.previewFileId].map(
        (fileStorageModuleFileId) => ({
          subjectId: input.assigneeId,
          fileStorageModuleFileId,
          variant: "owner",
        }),
      ),
    ),
  );
  await expect(service.publishResultFromRun(input)).resolves.toMatchObject({
    ...result,
    messageFileId: "preview",
  });
  expect(requestFixedResultPayment).toHaveBeenCalledWith(
    expect.objectContaining({ fileId: result.id, orderId: task.orderId }),
  );
  expect(owners).toHaveLength(2);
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
          withLifecycleLock: jest.fn((_id, run) => run()),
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
    const oldOriginal = {
      ...original,
      id: "old-original",
      bytes: Buffer.from("old result"),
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
          originalFileId: oldOriginal.id,
        },
        version,
      ],
      resultFileId: null as string | null,
      deliveredAt: null as string | null,
    };
    let grantedMethod: "GET" | "HEAD" = "GET";
    const hasGrant = jest.fn(
      async (id: string, path: string, method: string) =>
        id === "buyer" &&
        path ===
          "/api/rbac/subjects/buyer/ecommerce-module/orders/order/work/artifacts/original" &&
        method === grantedMethod,
    );
    const files = [preview, original, oldOriginal];
    const read = async ({ id }: { id: string }) =>
      files.find((file) => file.id === id) ?? null;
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
    ).resolves.toEqual(preview);
    await expect(
      service.artifact("buyer", "order", original.id, "GET"),
    ).rejects.toThrow("Order artifact does not exist");
    work.resultFileId = original.id;
    work.deliveredAt = new Date().toISOString();
    work.state = "delivered";
    for (const method of ["GET", "HEAD"] as const) {
      grantedMethod = method;
      await expect(
        service.artifact("buyer", "order", original.id, method),
      ).resolves.toEqual(original);
    }
    grantedMethod = "GET";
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
          new CreateKnowledge(service).execute("buyer", "order", original.id),
        ).resolves.toEqual({
          profileId: "profile",
          sourceId: "knowledge-source",
        });
      } else {
        await expect(
          service.profileKnowledgeResult("buyer", work as never),
        ).resolves.toBeUndefined();
        await expect(
          new CreateKnowledge(service).execute("buyer", "order", original.id),
        ).rejects.toThrow("cannot be indexed");
      }
      hasGrant.mockResolvedValue(true);
      await expect(
        service.artifact("other", "order", original.id, "GET"),
      ).rejects.toThrow("Order artifact does not exist");
      await expect(
        service.artifact("buyer", "order", oldOriginal.id, "GET"),
      ).rejects.toThrow("Order artifact does not exist");
      hasGrant.mockResolvedValue(false);
      await expect(
        service.artifact("buyer", "order", original.id, "GET"),
      ).rejects.toThrow("Order artifact does not exist");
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
      releasedAt: null as string | null,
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
      files: [
        {
          ...file,
          id: "superseded-draft",
          originalFileId: "old-original",
          previewFileId: "old-preview",
        },
        file,
      ],
      resultFileId: null as string | null,
      receiptFileId: null as string | null,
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
    const postOrderNotice = jest.fn(
      async (_: typeof task, _notice: { key: string; documentId: string }) =>
        undefined,
    );
    const queueSystemReply = jest
      .fn()
      .mockResolvedValueOnce({ id: "decision" })
      .mockResolvedValue(undefined);
    const releaseOrderFile = jest.fn(async ({ fileId }: { fileId: string }) => {
      const released = work.files.find((entry) => entry.id === fileId);
      if (!released) throw new Error("Unknown draft");
      released.releasedAt = "2026-01-01T00:00:00Z";
      work.resultFileId = released.originalFileId;
      return released;
    });
    let documentsAtCompletion: string[] = [];
    const applyStageDecision = jest.fn(async () => {
      documentsAtCompletion = postOrderNotice.mock.calls.map(
        ([, notice]) => notice.documentId,
      );
      task.status = "closed";
      return { applied: true, task };
    });
    const service = new Service({
      modules: {
        ecommerce: {
          order: {
            receipts: {
              forPayment: async () => ({
                name: "receipt.png",
                mimeType: "image/png",
                bytes: Uint8Array.of(1),
              }),
            },
            work: {
              findByOrder: async () => work,
              read: async () => work,
              releaseOrderFile,
              issueReceipt: async () => {
                work.receiptFileId = "receipt";
                return work;
              },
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
    expect(work.resultFileId).toBeNull();
    expect(work.receiptFileId).toBeNull();
    expect(postOrderNotice).not.toHaveBeenCalled();
    expect(task.status).toBe(status);
    expect(applyStageDecision).not.toHaveBeenCalled();
    const result = await service.consumePayment({
      orderId: "order",
      eventId: payment.id,
    });
    expect(result).toMatchObject({
      orderId: purchase.orderId,
      taskId: purchase.taskId,
      receipt: {
        id: "receipt",
        path: "/api/rbac/subjects/buyer/ecommerce-module/orders/order/work/artifacts/receipt",
      },
      result: deliver ? { id: "original" } : null,
      deliveryStatus: deliver ? "available" : "pending",
    });
    await expect(
      service.consumePayment({ orderId: "order", eventId: payment.id }),
    ).resolves.toEqual(result);
    const notices = postOrderNotice.mock.calls.map(([recipient, notice]) => ({
      taskId: recipient.id,
      orderId: recipient.orderId,
      customerId: recipient.customerId,
      key: notice.key,
      documentId: notice.documentId,
    }));
    const recipient = {
      taskId: purchase.taskId,
      orderId: purchase.orderId,
      customerId: purchase.customerId,
    };
    const expectedNotices = [
      ...(deliver
        ? [
            {
              ...recipient,
              key: "order-result:original",
              documentId: "original",
            },
          ]
        : []),
      { ...recipient, key: "order-receipt:event", documentId: "receipt" },
    ];
    expect(notices).toEqual(expect.arrayContaining(expectedNotices));
    for (const notice of notices) {
      expect(expectedNotices).toContainEqual(notice);
    }
    if (!paymentOnly) expect(applyStageDecision).not.toHaveBeenCalled();
    if (!deliver) {
      expect(releaseOrderFile).not.toHaveBeenCalled();
      expect(queueSystemReply).not.toHaveBeenCalled();
      return;
    }
    expect(result.files[0].original).toBeUndefined();
    if (paymentOnly) {
      expect(task.status).toBe("closed");
      expect(documentsAtCompletion).toContain("original");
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
