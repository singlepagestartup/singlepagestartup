import { randomUUID } from "node:crypto";
import type { ITaskWorkflow as Task } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import type { IOrderWork } from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import type { Service as Subject } from "../../index";
import { OrderChatCheckout } from "./checkout";
import { Service as CustomerWork } from "./index";
import { isSocialMessageExcludedFromOpenRouter } from "@sps/social/models/message/sdk/model";

function fixture(
  currency = { slug: "rub", symbol: "₽" },
  price = "500.00000000",
) {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    orderId: randomUUID(),
    customerId: randomUUID(),
    stageId: "payment",
    assigneeKind: "ai",
    assigneeId: randomUUID(),
    status: "active",
  } as Task;
  const stage = {
    id: task.stageId,
    name: "Оплата заказа",
    instruction: "Дождитесь оплаты заказа",
    invoiceAfterResult: true,
    actions: [],
  } as unknown as IFunnelStage;
  const fileId = randomUUID();
  const work = {
    kind: "individual-service",
    orderId: task.orderId,
    taskId: task.id,
    storeId: task.storeId,
    customerId: task.customerId,
    state: "awaiting-payment",
    resultInvoice: {
      id: "invoice-1",
      currencyId: currency.slug,
      purchaseQuote: {},
    },
    workPricing: { mode: "fixed-result", currencyId: currency.slug, price },
    files: [{ id: fileId, currencyId: currency.slug, price }],
  } as IOrderWork;
  const messages = new Map<string, Message>();
  const saved: (string | null)[] = [];
  const invoice = {
    status: "pending",
    provider: "stripe",
    paymentUrl: "https://payments.example/order",
  };
  const checkout = jest
    .fn()
    .mockResolvedValue({ billingModule: { invoices: [invoice] } });
  let locked = false;
  const subject = {
    modules: {
      crm: {
        task: {
          getFunnel: async () => ({ definition: { stages: [stage] } }),
          withTask: async (_: unknown, fn: (task: Task) => Promise<unknown>) =>
            fn(task),
        },
      },
      ecommerce: {
        storesToOrders: { find: async () => [] },
        order: {
          work: {
            findByOrder: async () => work,
            withOrderLock: async (_: string, run: () => Promise<void>) => run(),
          },
          repository: {
            patchFulfillment: async (_: string, patch: Partial<IOrderWork>) =>
              Object.assign(work, patch),
          },
        },
      },
      billing: {
        currency: { findById: async () => currency },
        paymentIntent: {
          isProviderAllowed: ({ provider }: { provider: string }) =>
            ["stripe", "paykeeper"].includes(provider),
        },
      },
      social: {
        message: {
          findById: async ({ id }: { id: string }) => messages.get(id),
        },
      },
    },
    repository: {
      withSubjectLock: async (_: unknown, fn: () => Promise<unknown>) => {
        locked = true;
        try {
          return await fn();
        } finally {
          locked = false;
        }
      },
    },
    ecommerceModuleOrderAssertAccess: jest.fn(),
    deanonymize: jest.fn(),
    ecommerceOrderCheckout: (request: unknown) => {
      expect(locked).toBe(false);
      return checkout(request);
    },
  } as unknown as Subject;
  const service = new OrderChatCheckout(subject, async (_, text, rows) => {
    const id = randomUUID();
    const message: Message = {
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
      title: null,
      className: null,
      metadata: null,
      subtitle: null,
      sourceSystemId: null,
      variant: "customer-work",
      description: text,
      workReplyKey: "order-checkout:" + id,
      interaction: rows ? { inline_keyboard: rows } : null,
    };
    messages.set(id, message);
    saved.push(text);
    return message;
  });
  const run = (
    input: Parameters<typeof service.execute>[1]["input"],
    owner = task.customerId,
  ) =>
    service.execute(owner, {
      input,
      storeId: task.storeId,
      taskId: task.id,
      operationKey: randomUUID(),
      operation: "chat-checkout",
    });
  const click = (
    value: string,
    messageId = work.paymentConversation!.promptId,
  ) => run({ kind: "button", messageId, value });
  const answer = async (text: string) => {
    const ctx = await service.context(task, stage);
    const id = randomUUID();
    const message = { id, description: text } as Message;
    messages.set(id, message);
    await service.answer(ctx!, work.paymentConversation!, message);
  };
  return {
    subject,
    service,
    stage,
    run,
    click,
    answer,
    work,
    task,
    checkout,
    messages,
    saved,
    invoice,
  };
}

it.each(["web", "telegram"] as const)(
  "routes an ordinary %s reply to the payment stage Decision and keeps receipt fields private",
  async (channelName) => {
    const f = fixture();
    const service = new CustomerWork(f.subject);
    const channel = { chatId: randomUUID(), threadId: randomUUID() };
    const profileId = randomUUID();
    const history: { message: Message; profileId: string }[] = [];
    const startReplyAction = jest.fn();
    const activity = jest.fn();
    let saved: Message | undefined;
    Object.assign(f.subject.modules.crm.task, {
      getFunnel: async () => ({
        kind: f.work.kind,
        definition: { stages: [f.stage] },
      }),
      getWork: async () => ({
        task: f.task,
        stage: f.stage,
        isServiceOrder: true,
      }),
      activity,
    });
    Object.assign(f.subject.modules.crm, {
      tasksToStages: {
        byOperation: jest.fn(),
        stateForTask: async () => undefined,
      },
    });
    Object.assign(service, {
      channel: async () => channel,
      replyChannel: async () => channel,
      assignedAgentProfile: async () => ({ id: f.task.assigneeId }),
      customerProfiles: async () => new Set([profileId]),
      messagePage: async () => ({
        entries: [...f.messages.values()]
          .filter((m) => m.workReplyKey)
          .map((message) => ({ message, profileId: f.task.assigneeId })),
        hasNextPage: false,
      }),
      threadHistoryThroughMessage: async () => history,
      savedMessageInThread: async () => saved,
      requireInputEvent: async ({ messageId }: { messageId: string }) => ({
        id: messageId,
        kind: "customer-message",
        pending: true,
        taskId: f.task.id,
        detail: { messageId },
        assignmentRevision: f.task.assignmentRevision,
      }),
      storeWorker: async () => true,
      requesterId: async () => f.task.customerId,
      ensureAssignedAgentInThread: async () => undefined,
      ensureProfile: async () => profileId,
      assignStageEmployee: async () => f.task,
      workFunding: async () => ({
        payer: "store-owner",
        currencyId: randomUUID(),
      }),
      view: async () => ({ taskId: f.task.id }),
      writeMessage: async (props: {
        text: string;
        requestMetadata: Message["metadata"];
      }) => {
        const message = {
          id: randomUUID(),
          description: props.text,
          metadata: props.requestMetadata,
          variant: "customer-work",
        } as Message;
        f.messages.set(message.id, message);
        saved = message;
        history.push({ message, profileId });
        return message;
      },
      startReplyAction,
    });
    jest
      .spyOn(
        service as unknown as { checkout: OrderChatCheckout },
        "checkout",
        "get",
      )
      .mockReturnValue(f.service);
    const send = async (text: string, replyToMessageId?: string) => {
      saved = undefined;
      if (channelName === "telegram") {
        await service.postTaskMessage(f.task, {
          ...channel,
          text,
          customerId: f.task.customerId,
          profileId,
          replyToMessageId,
          hasAttachments: false,
        });
      } else {
        await service.execute(f.task.customerId, {
          operation: "message",
          taskId: f.task.id,
          storeId: f.task.storeId,
          operationKey: randomUUID(),
          text,
        });
      }
      return history.at(-1)!.message;
    };
    await f.run({ kind: "begin" });
    await f.click("method:stripe");
    const invalid = await send("private-buyer@invalid");
    expect(isSocialMessageExcludedFromOpenRouter(invalid.metadata)).toBe(true);
    expect(f.work.paymentConversation!.step).toBe("email");
    const email = await send(
      "private-buyer@example.org",
      f.work.paymentConversation!.promptId,
    );
    expect(isSocialMessageExcludedFromOpenRouter(email.metadata)).toBe(true);
    expect(f.work.paymentConversation!.step).toBe("comment");
    const prompt = f.work.paymentConversation!.promptId;
    expect(f.messages.get(prompt)?.description).toContain(
      "Комментарий: нужен бумажный чек",
    );
    if (channelName === "telegram") {
      await expect(
        send("Комментарий: для бухгалтерии", randomUUID()),
      ).rejects.toThrow("no longer current");
    }
    const refusal = await send("Отмените заказ", prompt);
    expect(isSocialMessageExcludedFromOpenRouter(refusal.metadata)).toBe(false);
    expect(f.work.paymentConversation!.promptId).toBe(prompt);
    expect(startReplyAction).not.toHaveBeenCalled();
    expect(activity).not.toHaveBeenCalled();
    const check = () =>
      service.stageCheckContext({
        assigneeId: f.task.assigneeId!,
        assignmentRevision: f.task.assignmentRevision,
        taskId: f.task.id,
        storeId: f.task.storeId,
        eventId: history.at(-1)!.message.id,
        messageId: history.at(-1)!.message.id,
      });
    expect((await check()).messages.at(-1)?.content).toContain(
      refusal.description,
    );
    const note = "Для бухгалтерии: оплата уже прошла.";
    const comment = await send(
      (channelName === "web" ? "Comment: " : "Комментарий: ") + note,
      prompt,
    );
    expect(isSocialMessageExcludedFromOpenRouter(comment.metadata)).toBe(true);
    expect(f.work.paymentConversation).toMatchObject({
      step: "ready",
      commentMessageId: comment.id,
    });
    await send("Уточните статус заказа");
    const modelContext = JSON.stringify(await check());
    expect(modelContext).toContain("Уточните статус заказа");
    expect(modelContext).not.toContain("private-buyer@example.org");
    expect(modelContext).not.toContain("private-buyer@invalid");
    expect(modelContext).not.toContain(note);
    expect(startReplyAction).not.toHaveBeenCalled();
    await f.click("pay");
    expect(f.checkout).toHaveBeenCalledWith(
      expect.objectContaining({ email: email.description, comment: note }),
    );
  },
);

it.each([
  [{ slug: "token", symbol: "SPS" }, "≈ 3 SPS"],
  [{ slug: "rub", symbol: "₽" }, "2,5 ₽"],
] as const)("formats the checkout notice for %o", async (currency, display) => {
  const f = fixture(currency, "2.5");
  await f.run({ kind: "begin" });
  expect(f.saved[0]).toContain(`Счёт № invoice-1 на сумму ${display}.`);
  expect(f.work.files[0].price).toBe("2.5");
});

it.each([true, false])(
  "accepts and prices once, validates email, supports back, and sends the exact order to checkout (skip comment: %s)",
  async (skip) => {
    const f = fixture();
    await f.run({ kind: "begin" });
    await f.run({ kind: "begin" });
    expect(f.saved).toEqual([
      "Счёт № invoice-1 на сумму 500 ₽.\nВыберите способ оплаты.",
    ]);
    const first = f.work.paymentConversation!.promptId;
    expect(
      f.messages
        .get(first)
        ?.interaction?.inline_keyboard.flat()
        .map((b: { text: string }) => b.text),
    ).toEqual(["Stripe", "PayKeeper"]);
    await expect(f.click("method:dummy")).rejects.toThrow(
      "Unknown checkout button",
    );
    await f.click("method:paykeeper");
    await f.answer("incorrect");
    expect(f.work.paymentConversation!.step).toBe("email");
    await f.click("back");
    await f.click("method:stripe", first);
    expect(f.work.paymentConversation!.step).toBe("method");
    await f.click("method:stripe");
    await f.answer("buyer@example.org");
    if (skip) {
      await f.click("skip");
    } else {
      await f.answer("Нужен электронный чек.");
    }
    expect(f.checkout).not.toHaveBeenCalled();
    const ready = f.work.paymentConversation!.promptId;
    f.checkout.mockRejectedValueOnce(new Error("Provider unavailable"));
    await expect(f.click("pay")).rejects.toThrow("Provider unavailable");
    expect(f.work.paymentConversation!.promptId).toBe(ready);
    expect(await f.click("pay")).toBe(f.invoice.paymentUrl);
    expect(f.checkout).toHaveBeenLastCalledWith({
      id: f.task.customerId,
      provider: "stripe",
      email: "buyer@example.org",
      comment: skip ? undefined : "Нужен электронный чек.",
      ecommerceModule: { orders: [{ id: f.task.orderId }] },
    });
    expect(
      f.messages.get(f.work.paymentConversation!.promptId)?.interaction
        ?.inline_keyboard[0][0].url,
    ).toBe(f.invoice.paymentUrl);
    const ctx = await f.service.context(f.task, f.stage);
    await f.service.begin(ctx!, true);
    expect(
      f.messages.get(f.work.paymentConversation!.promptId)?.interaction
        ?.inline_keyboard[0][0].url,
    ).toBe(f.invoice.paymentUrl);
    await f.click("pay", ready);
    expect(f.checkout).toHaveBeenCalledTimes(2);
  },
);

it("does not open payment for a different buyer, a paid order, or a file invalidated after acceptance", async () => {
  const f = fixture();
  await expect(f.run({ kind: "begin" }, randomUUID())).rejects.toThrow(
    "Order not found",
  );
  f.work.files[0].invalidatedByCartEdit = true;
  await f.run({ kind: "begin" });
  delete f.work.files[0].invalidatedByCartEdit;
  f.work.state = "paid";
  await f.run({ kind: "begin" });
  expect(f.saved).toHaveLength(0);
  expect(f.checkout).not.toHaveBeenCalled();
});

it("waits for the payment notification once an invoice has already settled", async () => {
  const f = fixture();
  f.invoice.status = "paid";
  await f.run({ kind: "begin" });
  await f.click("method:stripe");
  await f.answer("buyer@example.org");
  await f.click("skip");
  const button = f.work.paymentConversation!.promptId;
  await f.click("pay", button);
  await f.click("pay", button);
  expect(f.checkout).toHaveBeenCalledTimes(1);
  expect(f.work.paymentConversation!.step).toBe("confirming");
});

it("requires a published result at the designated active stage", async () => {
  const f = fixture();
  f.work.files = [];
  await f.run({ kind: "begin" });
  expect(f.saved).toHaveLength(0);
  f.task.status = "closed";
  await f.run({ kind: "begin" });
  expect(f.checkout).not.toHaveBeenCalled();
});
it("does not begin checkout for a metered order", async () => {
  const f = fixture();
  f.work.paymentMode = "metered";
  await f.run({ kind: "begin" });
  expect(f.saved).toEqual([]);
  expect(f.checkout).not.toHaveBeenCalled();
});
