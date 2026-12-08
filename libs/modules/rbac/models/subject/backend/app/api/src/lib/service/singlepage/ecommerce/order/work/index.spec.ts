import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { Service } from "./index";
import type { Service as Subject } from "../../../index";
import { pdfOrderResult } from "./utils";
import { Service as PersonalSources } from "../../../social-module/profile/knowledge/personal";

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
    operationKey: "work-result:attempt",
    originalFileId: "original",
    previewFileId: "preview",
    price: "0",
    currencyId: "currency",
  };
  let locked = false;
  const read = jest
    .fn()
    .mockResolvedValueOnce({ files: [] })
    .mockResolvedValue({ files: [result] });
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
              stage: { id: string };
            }) => unknown,
          ) => run({ task, stage: { id: "stage" } }),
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

  await expect(service.publishResultFromRun(input)).resolves.toBe(result);
  await expect(service.publishResultFromRun(input)).resolves.toBe(result);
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

it("renders legacy business brief text under the preview ID while keeping the original and other services private", async () => {
  const text =
    "Исходные факты о работе.\n".repeat(35) + "Полное уточнение в конце брифа.";
  const { original, preview } = await pdfOrderResult("legacy", text);
  const file = {
    operationKey: "work-result:legacy",
    id: "preview",
    previewName: preview.name,
    previewFileId: "preview",
    previewMimeType: "application/pdf",
    originalFileId: "original",
    originalMimeType: "application/pdf",
  };
  const work = {
    kind: "individual-service",
    state: "awaiting-result",
    orderId: "order",
    customerId: "buyer",
    taskId: "task",
    storeId: "store",
    files: [file],
    decisions: [],
    fulfillment: [],
  };
  const offer = {
    id: "offer",
    storeId: "store",
    productId: "product",
    settings: { closedForNewOrders: true, fullTextDraftPreview: true },
  };
  const line = { orderId: "order", offerId: "offer", productId: "product" };
  const findOffer = jest.fn().mockResolvedValue(offer);
  const findLines = jest.fn().mockResolvedValue([line]);
  const readPrivate = jest.fn(async ({ id }) =>
    id === "original" ? original : preview,
  );
  const subject = {
    ecommerceModuleOrderAssertAccess: jest.fn(),
    module: {
      subjectsToEcommerceModuleOrders: {
        find: jest.fn().mockResolvedValue([]),
      },
    },
    modules: {
      crm: {
        task: {
          findById: jest.fn().mockResolvedValue({
            ...work,
            productId: "product",
            offerId: "offer",
          }),
        },
      },
      ecommerce: {
        order: {
          work: {
            tariff: EcommerceOrderWork.prototype.tariff,
            findByOrder: jest.fn().mockResolvedValue(work),
            read: jest.fn().mockResolvedValue(work),
          },
        },
        storesToProducts: { findById: findOffer },
        ordersToProducts: { find: findLines },
      },
      fileStorage: { file: { privateContent: { findById: readPrivate } } },
    },
  };
  const service = new Service(subject as unknown as Subject);
  const view = await service.read("buyer", work);
  expect(view.files[0]).toMatchObject({
    id: file.previewFileId,
    previewMimeType: "text/plain",
  });
  const draft = await service.artifact("buyer", "order", "preview", "GET");
  expect(draft).toMatchObject({ id: "preview", mimeType: "text/plain" });
  expect(Buffer.from(draft.bytes).toString()).toContain(
    "Полное уточнение в конце брифа.",
  );
  expect(Buffer.from(draft.bytes).toString()).not.toContain("ПРЕДПРОСМОТР");

  readPrivate.mockClear();
  await expect(
    service.artifact("buyer", "order", "original", "GET"),
  ).rejects.toThrow("Order artifact does not exist");
  expect(readPrivate).not.toHaveBeenCalled();
  findOffer.mockResolvedValueOnce({
    ...offer,
    settings: { closedForNewOrders: true },
  });
  await expect(
    service.artifact("buyer", "order", "preview", "GET"),
  ).resolves.toBe(preview);
  expect(readPrivate).toHaveBeenCalledWith({ id: "preview" });
  readPrivate.mockClear();
  findLines.mockResolvedValueOnce([{ ...line, offerId: "another-offer" }]);
  await expect(
    service.artifact("buyer", "order", "preview", "GET"),
  ).resolves.toBe(preview);
  expect(readPrivate.mock.calls).toEqual([[{ id: "preview" }]]);
});

it("opens a completed metered document and saves only that granted file to the buyer's knowledge", async () => {
  const document = {
    fileId: "pdf-file",
    name: "brief.pdf",
    mimeType: "application/pdf",
    digest: "a".repeat(64),
  };
  const work = {
    kind: "individual-service",
    orderId: "order",
    taskId: "task",
    customerId: "buyer",
    storeId: "store",
    paymentMode: "metered",
    workTariff: {},
    state: "completed",
    files: [],
    sharedDocument: document,
  };
  const file = { ...document, id: document.fileId, bytes: Buffer.from("PDF") };
  const hasGrant = jest.fn().mockResolvedValue(true);
  const read = jest.fn().mockResolvedValue(file);
  const service = new Service({
    ecommerceModuleOrderAssertAccess: async () => undefined,
    protectedFile: { hasGrant },
    repository: { withSubjectLock: (_: unknown, run: () => unknown) => run() },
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
      },
    },
  } as unknown as Subject);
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
    await expect(
      service.profileKnowledgeResult("buyer", work as never),
    ).resolves.toEqual({
      id: document.fileId,
      versionId: document.fileId,
      name: document.name,
      mimeType: document.mimeType,
      savedToKnowledge: false,
    });
    await expect(
      service.artifact("buyer", "order", document.fileId, "GET"),
    ).resolves.toBe(file);
    await expect(
      service.setArtifactKnowledge("buyer", "order", document.fileId, "POST"),
    ).resolves.toEqual({
      profileId: "profile",
      sourceId: "knowledge-source",
    });
    expect(save).toHaveBeenCalledWith(
      "buyer",
      "profile",
      { orderId: "order", versionId: document.fileId },
      expect.any(File),
    );
    expect(read).toHaveBeenCalledWith({
      id: document.fileId,
      digest: document.digest,
      mimeType: document.mimeType,
    });
    await expect(
      service.setArtifactKnowledge(
        "stranger",
        "order",
        document.fileId,
        "POST",
      ),
    ).rejects.toThrow("Delivered order result is unavailable");
    await expect(
      service.setArtifactKnowledge("buyer", "order", "other-file", "POST"),
    ).rejects.toThrow("Delivered order result is unavailable");
    hasGrant.mockResolvedValueOnce(false);
    await expect(
      service.artifact("buyer", "order", document.fileId, "GET"),
    ).rejects.toThrow("Order artifact does not exist");
    read.mockResolvedValueOnce(null);
    await expect(
      service.artifact("buyer", "order", document.fileId, "GET"),
    ).rejects.toThrow("Order artifact does not exist");
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    profile.mockRestore();
    source.mockRestore();
    save.mockRestore();
  }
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
      acceptedFileId: null as string | null,
      resultFileId: null as string | null,
      deliveredAt: null as string | null,
    };
    const hasGrant = jest.fn().mockResolvedValue(true);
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
      protectedFile: { hasGrant },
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
    work.acceptedFileId = version.id;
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
  ["opens checkout after a customized stage completes", false],
  ["opens checkout and resumes it at the configured payment stage", true],
] as const)("%s", async (_title, configuredCheckout) => {
  const scope = {
    orderId: "order",
    storeId: "store",
    taskId: "task",
    customerId: "buyer",
  };
  const file = {
    id: "result",
    previewFileId: "preview",
    originalFileId: "original",
    price: "50",
    currencyId: "currency",
  };
  const saved = {
    ...scope,
    kind: "individual-service",
    workPricing: { mode: "fixed-result", currencyId: "currency", price: "50" },
    state: "awaiting-result",
    acceptedFileId: null as string | null,
    files: [file],
    decisions: [] as { fileId: string; kind: string; operationKey: string }[],
    fulfillment: [],
  };
  const task = {
    ...scope,
    id: scope.taskId,
    stageId: "review",
    status: "active",
    revision: 3,
  };
  const next = { ...task, stageId: "fulfill", revision: 4 };
  let current = task;
  const terminal = {
    ...next,
    status: "closed",
    outcome: "completed",
    revision: 5,
  };
  const stages = [
    {
      id: "review",
      actions: [
        {
          id: "accepted",
          actors: ["system"],
          evidence: ["result-accepted"],
          nextStageId: next.stageId,
        },
      ],
    },
    {
      id: next.stageId,
      ...(configuredCheckout && { behavior: "external-event" }),
      actions: configuredCheckout
        ? [
            {
              id: "confirmed",
              actors: ["system"],
              evidence: ["external-event"],
              nextStageId: "deliver",
            },
          ]
        : [],
    },
    ...(configuredCheckout
      ? [
          {
            id: "deliver",
            output: "chat",
            defaultAssigneeSubjectId: "delivery-agent",
            actions: [
              {
                id: "delivered",
                actors: ["system"],
                evidence: ["file-access"],
                outcome: "completed",
              },
            ],
          },
        ]
      : []),
  ];
  const beginOrderCheckout = jest.fn(async () => {
    expect(saved.state).toBe("awaiting-payment");
    expect(saved.acceptedFileId).toBe(file.id);
  });
  const completeFixedDiscussion = jest.fn(async () => {
    expect(saved.state).toBe("accepted");
    saved.state = "awaiting-payment";
  });
  const queueStageEntry = jest.fn();
  const requestFixedResultPayment = jest.fn(
    async ({ fileId }: { fileId: string }) => {
      expect(fileId).toBe(file.id);
      saved.state = "awaiting-payment";
    },
  );
  const transition = jest.fn(async () => {
    current = next;
    return next;
  });
  const service = new Service({
    repository: {
      withSubjectLock: async (_: unknown, run: () => Promise<unknown>) => run(),
    },
    ecommerceModuleOrderAssertAccess: jest.fn().mockResolvedValue(undefined),
    authenticationMe: jest.fn().mockResolvedValue({ authenticated: true }),
    customerWork: {
      assignStageEmployee: jest.fn().mockResolvedValue(next),
      queueStageEntry,
      beginOrderCheckout,
    },
    modules: {
      crm: {
        task: {
          withTask: async (
            _: unknown,
            run: (current: typeof task) => Promise<unknown>,
          ) => run(current),
          getFunnel: jest.fn().mockResolvedValue({ definition: { stages } }),
          transition,
        },
        tasksToStages: {
          byOperation: jest.fn().mockResolvedValue({
            kind: "transitioned",
            detail: {
              previousStageId: task.stageId,
              stageId: next.stageId,
              evidence: {
                kind: "result-accepted",
                orderId: scope.orderId,
                fileId: file.id,
              },
            },
          }),
        },
      },
      ecommerce: {
        order: {
          work: {
            read: async () => saved,
            assertCurrentFile: jest.fn(),
            assertResultQuantitySnapshot: jest.fn(),
            findByOrder: async () => saved,
            completeFixedDiscussion,
            requestFixedResultPayment,
            accept: async ({ operationKey }: { operationKey: string }) => {
              if (saved.acceptedFileId) {
                return saved;
              }
              saved.state = "accepted";
              saved.acceptedFileId = file.id;
              saved.decisions.push({
                kind: "accepted",
                fileId: file.id,
                operationKey,
              });
              return saved;
            },
          },
        },
      },
    },
  } as unknown as Subject);
  const command = {
    orderId: scope.orderId,
    taskId: scope.taskId,
    storeId: scope.storeId,
    fileId: file.previewFileId,
    operationKey: "accept",
  };
  await expect(
    service.accept(scope.customerId, command),
  ).resolves.toMatchObject({
    state: configuredCheckout ? "awaiting-payment" : "accepted",
    acceptedFileId: file.id,
  });
  if (configuredCheckout) {
    expect(queueStageEntry).not.toHaveBeenCalled();
    expect(beginOrderCheckout).toHaveBeenCalledTimes(1);
    saved.state = "accepted";
    await expect(
      service.accept(scope.customerId, command),
    ).resolves.toMatchObject({
      state: "awaiting-payment",
      acceptedFileId: file.id,
    });
    expect(transition).toHaveBeenCalledTimes(1);
    expect(requestFixedResultPayment).toHaveBeenCalledTimes(2);
    expect(completeFixedDiscussion).not.toHaveBeenCalled();
    return;
  }
  expect(queueStageEntry).toHaveBeenCalledWith(next);
  expect(beginOrderCheckout).not.toHaveBeenCalled();
  await expect(
    service.assertPaymentStage(scope.customerId, scope.orderId),
  ).rejects.toThrow("not awaiting payment");

  await service.completeTask(terminal as never);
  await expect(
    service.assertPaymentStage(scope.customerId, scope.orderId),
  ).resolves.toBeUndefined();
  expect(beginOrderCheckout).toHaveBeenCalledTimes(1);
  expect(saved.acceptedFileId).toBe(file.id);
});
