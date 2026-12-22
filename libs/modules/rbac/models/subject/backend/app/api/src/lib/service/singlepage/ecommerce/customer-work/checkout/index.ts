import { randomUUID } from "node:crypto";
import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import { z } from "zod";
import { formatWalletTokens } from "@sps/shared-utils";
import type { ITaskWorkflow as Task } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { type IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import type {
  IOrderWork,
  IOrderPaymentConversation,
} from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import {
  isStoreTest,
  type TCustomerWorkCommand,
} from "@sps/rbac/models/subject/sdk/model";
import {
  orderCheckoutProviders,
  orderPaymentProviderLabel,
  readOrderCheckoutButtons,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as Subject } from "../../../index";

type Command = Extract<TCustomerWorkCommand, { operation: "chat-checkout" }>;
type State = IOrderPaymentConversation;
type Button =
  { text: string; callback_data: string } | { text: string; url: string };
export interface IOrderChatCheckoutContext {
  task: Task;
  work: IOrderWork;
  ru: boolean;
}
interface IPaymentRequest {
  id: string;
  email: string;
  provider: string;
  comment?: string;
  ecommerceModule: { orders: { id: string }[] };
}

export class OrderChatCheckout {
  constructor(
    private readonly subject: Subject,
    private readonly post: (
      task: Task,
      text: string,
      keyboard?: Button[][],
    ) => Promise<Message>,
  ) {}

  async context(
    task: Task,
    stage?: IFunnelStage,
  ): Promise<IOrderChatCheckoutContext | undefined> {
    if (!stage || !task.orderId || isStoreTest(task.openingKey)) {
      return;
    }
    const work = await this.subject.modules.ecommerce.order.work.findByOrder(
      task.orderId,
    );
    if (
      !work ||
      work.taskId !== task.id ||
      work.customerId !== task.customerId ||
      work.storeId !== task.storeId ||
      work.state !== "awaiting-payment" ||
      isMeteredPaymentMode(work.paymentMode) ||
      (work.kind === "physical-order" && stage.behavior !== "external-event") ||
      work.paid ||
      (work.kind === "individual-service" &&
        (task.status === "closed" ||
          !stage.invoiceAfterResult ||
          !work.resultInvoice ||
          work.workPricing?.mode !== "fixed-result" ||
          !work.files.at(-1) ||
          work.files.at(-1)?.invalidatedByCartEdit))
    ) {
      return;
    }
    return { task, work, ru: /\p{Script=Cyrillic}/u.test(stage.name) };
  }

  current(work: IOrderWork) {
    const state = work.paymentConversation;
    return state && state.fileId === (work.files.at(-1)?.id ?? null)
      ? state
      : undefined;
  }

  decisionButtons(state: State, message: Message, allowPay: boolean) {
    if (state.promptId !== message.id) {
      return [];
    }
    const buttons = readOrderCheckoutButtons(message)?.flat() ?? [];
    return buttons.filter((button) => {
      if (!("callback_data" in button)) {
        return false;
      }
      const value = button.callback_data;
      if (state.step === "method") {
        return (
          value === "back" ||
          this.providers().some((provider) => value === `method:${provider}`)
        );
      }
      if (state.step === "email") {
        return value === "back";
      }
      if (state.step === "comment") {
        return value === "skip" || value === "back";
      }
      return state.step === "ready" && allowPay && value === "pay";
    });
  }

  private providers() {
    return orderCheckoutProviders.filter((provider) =>
      this.subject.modules.billing.paymentIntent.isProviderAllowed({
        provider,
      }),
    );
  }

  private async prompt(
    ctx: IOrderChatCheckoutContext,
    state: Omit<State, "promptId" | "fileId">,
    text: string,
    buttons: Button[],
  ) {
    const message = await this.post(
      ctx.task,
      text,
      buttons.map((button) => [button]),
    );
    await this.subject.modules.ecommerce.order.repository.patchFulfillment(
      ctx.work.orderId,
      {
        paymentConversation: {
          ...state,
          fileId: ctx.work.files.at(-1)?.id ?? null,
          promptId: message.id,
        },
      },
    );
  }

  private methods(ctx: IOrderChatCheckoutContext, invoiceLabel?: string) {
    const buttons = this.providers().map((provider) => ({
      text: orderPaymentProviderLabel(provider, ctx.ru ? "ru" : "en"),
      callback_data: "method:" + provider,
    }));
    let text = ctx.ru ? "Выберите способ оплаты." : "Choose a payment method.";
    if (!buttons.length) {
      text = ctx.ru
        ? "Сейчас нет доступных способов оплаты."
        : "No payment methods are currently available.";
      buttons.push({
        text: ctx.ru ? "Проверить снова" : "Check again",
        callback_data: "back",
      });
    }
    return this.prompt(
      ctx,
      { step: "method" },
      [invoiceLabel, text].filter(Boolean).join("\n"),
      buttons,
    );
  }

  async begin(ctx: IOrderChatCheckoutContext, repeat = false) {
    const orders = this.subject.modules.ecommerce.order.work;
    await orders.withOrderLock(ctx.work.orderId, async () => {
      const work = await orders.findByOrder(ctx.work.orderId);
      if (
        !work ||
        work.state !== "awaiting-payment" ||
        work.paid ||
        work.files.at(-1)?.id !== ctx.work.files.at(-1)?.id
      ) {
        return;
      }
      const current = this.current(work);
      if (current) {
        if (repeat && current.step !== "confirming") {
          const message = await this.subject.modules.social.message.findById({
            id: current.promptId,
          });
          if (message?.description) {
            const buttons = readOrderCheckoutButtons(message)?.flat() ?? [];
            await this.prompt(ctx, current, message.description, buttons);
          }
        }
        return;
      }
      await this.open({ ...ctx, work });
    });
  }

  private async open(ctx: IOrderChatCheckoutContext) {
    const pricing = ctx.work.workPricing;
    const agreed = pricing?.mode === "fixed-result" ? pricing : undefined;
    if (agreed) {
      const currency = await this.subject.modules.billing.currency.findById({
        id: agreed.currencyId,
      });
      if (!currency) {
        throw new Error("Conflict error. The invoice currency is unavailable");
      }
      const language = ctx.ru ? "ru" : "en";
      const amount =
        currency.slug === "token"
          ? formatWalletTokens(agreed.price, language, { approximate: true })
          : new Intl.NumberFormat(language, {
              maximumFractionDigits: 12,
            }).format(agreed.price as `${number}`);
      const price = `${amount} ${currency.symbol}`;
      const id = ctx.work.resultInvoice!.id;
      return this.methods(
        ctx,
        ctx.ru
          ? `Счёт № ${id} на сумму ${price}.`
          : `Invoice ${id}. Amount due: ${price}.`,
      );
    }
    await this.methods(ctx);
  }

  private changeMethod(ru: boolean) {
    return {
      text: ru ? "Изменить способ оплаты" : "Change payment method",
      callback_data: "back",
    };
  }

  private ready(
    ctx: IOrderChatCheckoutContext,
    state: State,
    commentMessageId?: string,
  ) {
    return this.prompt(
      ctx,
      {
        step: "ready",
        provider: state.provider,
        emailMessageId: state.emailMessageId,
        commentMessageId,
      },
      ctx.ru
        ? "Всё готово. Перейдите к оплате заказа."
        : "Your order is ready for payment.",
      [
        {
          text: ctx.ru ? "Перейти к оплате" : "Proceed to payment",
          callback_data: "pay",
        },
      ],
    );
  }

  async answer(ctx: IOrderChatCheckoutContext, state: State, message: Message) {
    if (state.step === "email") {
      const email = z.email().safeParse(message.description?.trim());
      if (!email.success) {
        await this.prompt(
          ctx,
          { step: "email", provider: state.provider },
          ctx.ru
            ? "Проверьте адрес и отправьте email для чека ещё раз."
            : "Check the address and send your receipt email again.",
          [this.changeMethod(ctx.ru)],
        );
        return;
      }
      await this.prompt(
        ctx,
        {
          step: "comment",
          provider: state.provider,
          emailMessageId: message.id,
        },
        ctx.work.kind === "individual-service"
          ? ctx.ru
            ? "Начните комментарий к оплате со слова «Комментарий», например «Комментарий: нужен бумажный чек». Или выберите «Без комментария»."
            : "Start your payment note with “Comment”, for example “Comment: Please include a paper receipt”. Or choose “No comment”."
          : ctx.ru
            ? "Добавьте комментарий к заказу или выберите «Без комментария»."
            : "Send an order comment or choose “No comment”.",
        [
          {
            text: ctx.ru ? "Без комментария" : "No comment",
            callback_data: "skip",
          },
          this.changeMethod(ctx.ru),
        ],
      );
    } else if (state.step === "comment") {
      await this.ready(ctx, state, message.id);
    }
  }

  private async click(
    ctx: IOrderChatCheckoutContext,
    input: Extract<Command["input"], { kind: "button" }>,
  ): Promise<IPaymentRequest | undefined> {
    const state = this.current(ctx.work);
    if (!state || state.promptId !== input.messageId) {
      return;
    }
    const prompt = await this.subject.modules.social.message.findById({
      id: state.promptId,
    });
    if (
      !prompt ||
      !readOrderCheckoutButtons(prompt)
        ?.flat()
        .some((b) => "callback_data" in b && b.callback_data === input.value)
    ) {
      throw new Error("Validation error. Unknown checkout button");
    }
    if (input.value === "back") {
      await this.methods(ctx);
    } else if (state.step === "method") {
      const provider = this.providers().find(
        (p) => "method:" + p === input.value,
      );
      if (!provider) {
        await this.methods(ctx);
        return;
      }
      const name = orderPaymentProviderLabel(provider, ctx.ru ? "ru" : "en");
      await this.prompt(
        ctx,
        { step: "email", provider },
        ctx.ru
          ? `Способ оплаты — ${name}. Отправьте email для чека.`
          : `Payment method: ${name}. Send your receipt email.`,
        [this.changeMethod(ctx.ru)],
      );
    } else if (state.step === "comment" && input.value === "skip") {
      await this.ready(ctx, state);
    } else if (
      state.step === "ready" &&
      input.value === "pay" &&
      state.provider &&
      state.emailMessageId
    ) {
      if (!this.providers().some((p) => p === state.provider)) {
        await this.methods(ctx);
        return;
      }
      const messages = this.subject.modules.social.message;
      const email = await messages.findById({ id: state.emailMessageId });
      const comment = state.commentMessageId
        ? await messages.findById({ id: state.commentMessageId })
        : undefined;
      return {
        id: ctx.task.customerId,
        provider: state.provider,
        email: z.email().parse(email?.description?.trim()),
        comment:
          typeof comment?.metadata?.customerWorkCheckoutComment === "string"
            ? comment.metadata.customerWorkCheckoutComment
            : (comment?.description ?? undefined),
        ecommerceModule: { orders: [{ id: ctx.work.orderId }] },
      };
    }
    return undefined;
  }

  async execute(
    customerId: string,
    command: Command,
    button?: { verify(task: Task): Promise<void>; telegramActionId?: string },
  ) {
    const actionId = button?.telegramActionId;
    const actions = this.subject.modules.social.action;
    const locked = <T>(
      operation: (ctx: IOrderChatCheckoutContext | undefined) => Promise<T>,
      verify = false,
    ) =>
      this.subject.repository.withSubjectLock({ subjectId: customerId }, () =>
        this.subject.modules.crm.task.withTask(command, async (task) => {
          if (!task.orderId || task.customerId !== customerId) {
            throw new Error("Not Found error. Order not found");
          }
          await this.subject.ecommerceModuleOrderAssertAccess({
            subjectId: customerId,
            orderId: task.orderId,
          });
          if (verify && button) {
            await button.verify(task);
            if (
              actionId &&
              (await actions.findById({ id: actionId }))?.payload
                ?.acknowledged === true
            )
              return;
          }
          const funnel = await this.subject.modules.crm.task.getFunnel(command);
          const ctx = await this.context(
            task,
            funnel.definition.stages.find(
              (s) => s.id === task.stageId && !s.archived,
            ),
          );
          return operation(ctx);
        }),
      );
    const input = command.input;
    if (input.kind !== "button") {
      await locked(async (ctx) => {
        if (ctx) await this.begin(ctx);
      });
      return;
    }
    const attemptId = actionId ? randomUUID() : undefined;
    const acknowledge = async () => {
      if (actionId) await actions.acknowledgeChatButton(actionId);
    };
    const prepare = () =>
      locked(async (ctx) => {
        if (!ctx) {
          if (button)
            throw new Error(
              "Conflict error. The checkout step is no longer current",
            );
          return;
        }
        const state = this.current(ctx.work);
        if (actionId && state?.promptId !== input.messageId)
          throw new Error(
            "Not Found error. This Telegram button is unavailable",
          );
        const pending = state?.pendingButtonPayment;
        if (pending && pending.expiresAt > Date.now()) {
          if (pending.operationKey === actionId) return "pending" as const;
          throw new Error("Conflict error. Payment is already in progress");
        }
        const request = await this.click(ctx, input);
        if (request && actionId && attemptId && state) {
          await this.subject.modules.ecommerce.order.repository.patchFulfillment(
            ctx.work.orderId,
            {
              paymentConversation: {
                ...state,
                pendingButtonPayment: {
                  operationKey: actionId,
                  attemptId,
                  expiresAt: Date.now() + 120_000,
                },
              },
            },
          );
        } else if (!request) await acknowledge();
        return request;
      }, true);
    let request = await prepare();
    const waitUntil = Date.now() + 5_000;
    while (request === "pending" && Date.now() < waitUntil) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      request = await prepare();
    }
    if (request === "pending")
      throw new Error("Unavailable error. Payment is still in progress");
    if (!request) return;

    // Provider dispatch may call back into the API. Release the conversation locks first.
    try {
      await this.subject.deanonymize({ id: customerId, email: request.email });
      const result = await this.subject.ecommerceOrderCheckout(request);
      const invoice = result.billingModule.invoices[0];
      const paid = invoice?.status === "paid" || invoice?.provider === "dummy";
      const url = paid
        ? undefined
        : z.httpUrl().safeParse(invoice?.paymentUrl).data;
      if (!paid && !url)
        throw new Error(
          "Платёжная система не вернула ссылку. Попробуйте ещё раз.",
        );
      await locked(async (ctx) => {
        const state = ctx && this.current(ctx.work);
        if (ctx && state?.promptId === input.messageId) {
          if (attemptId && state.pendingButtonPayment?.attemptId !== attemptId)
            throw new Error("Conflict error. Payment attempt was superseded");
          if (url)
            await this.prompt(
              ctx,
              { step: "link", provider: state.provider },
              ctx.ru
                ? "Платёжная ссылка готова."
                : "Your payment link is ready.",
              [{ text: ctx.ru ? "Оплатить заказ" : "Pay for order", url }],
            );
          else
            await this.prompt(
              ctx,
              { step: "confirming" },
              ctx.ru ? "Проверяем оплату заказа." : "Checking your payment.",
              [],
            );
        }
        await acknowledge();
      });
      return url;
    } catch (error) {
      if (attemptId)
        await locked(async (ctx) => {
          const state = ctx && this.current(ctx.work);
          if (
            !ctx ||
            !state ||
            state.pendingButtonPayment?.attemptId !== attemptId
          )
            return;
          const { pendingButtonPayment, ...available } = state;
          await this.subject.modules.ecommerce.order.repository.patchFulfillment(
            ctx.work.orderId,
            { paymentConversation: available },
          );
        });
      throw error;
    }
  }
}
