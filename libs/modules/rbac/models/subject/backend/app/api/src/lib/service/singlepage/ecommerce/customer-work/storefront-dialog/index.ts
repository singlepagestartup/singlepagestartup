import { createHash } from "node:crypto";
import { z } from "zod";
import {
  orderDisplayStatus,
  orderStatusLabel,
} from "@sps/ecommerce/models/order/sdk/model";
import {
  readStorefrontDialogButtons,
  storefrontDialogIntent,
  readStorefrontOrderButtons,
  readStorefrontOrderCallback,
  type IStorefrontConversation,
  type IAttachedProductReference,
  type TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model";
import { getLocalizedText } from "@sps/shared-utils/localized-text";
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { getLocalizedProfilePlainText } from "@sps/social/models/profile/sdk/model";
import type { Service as Subject } from "../../../index";
import {
  customerWorkAttachments,
  customerWorkAttachmentDigest,
  prepareCustomerWorkAttachments,
} from "../media";
import { criteria, isStorefrontConsultation } from "../utils";

export interface IStorefrontDialogContext {
  storeId: string;
  files: File[];
  sourceSystemId?: string;
  replyToMessageId?: string;
  senderAccessToken?: string;
  afterCommit: (work: () => Promise<void>) => void;
  quietReopen?: boolean;
  telegram?: boolean;
  onReply?: (
    conversation: IStorefrontConversation,
    message: Message,
  ) => Promise<void>;
  current: () => Promise<IStorefrontConversation | undefined>;
  select: (conversation: IStorefrontConversation) => Promise<void>;
  orders: () => Promise<IStorefrontConversation[]>;
  openConsultation: () => Promise<IStorefrontConversation>;
  order: (
    productId: string,
    sourceTaskId: string,
    originMessageId: string,
  ) => Promise<IStorefrontConversation>;
  resume: (taskId: string) => Promise<IStorefrontConversation>;
  verifyThread?: (conversation: IStorefrontConversation) => Promise<void>;
}

interface IDialogButton {
  text: string;
  callback_data: string;
}

interface IDialogReply {
  productCardReference?: IAttachedProductReference;
  text: string;
  buttons: IDialogButton[][];
}

type TDialogLanguage = TStorefrontDialogTurn["language"];
type TDialogButtonTurn = Extract<TStorefrontDialogTurn, { kind: "button" }>;

const pageSize = 5;
const uuid = z.uuid();

const labels = {
  ru: {
    greeting:
      "Здравствуйте! Помогу с выбором товара, услуги или с поиском вашего заказа. Напишите, что вам нужно.",
    catalog: "Каталог",
    orders: "Мои заказы",
    back: "К консультанту",
    backText: "Вы в чате с консультантом. Чем помочь?",
    emptyCatalog: "Каталог пока пуст.",
    emptyOrders: "У вас пока нет заказов в этом магазине.",
    orderMissing: "Заказ не найден. Выберите его в списке своих заказов.",
    order: "Заказать",
    open: "Открыть переписку",
    previous: "Назад",
    next: "Дальше",
    status: "Статус",
    price: "Цена",
    noPrice: "Цена пока недоступна.",
    noOrder: "Заказ в чате для этой позиции недоступен.",
    resume: "Продолжите переписку здесь.",
    support: "По завершённому заказу здесь отвечает сотрудник магазина.",
    closed: "Переписка по этому заказу закрыта.",
    last: "Последнее сообщение",
    earlier: "Ранее в переписке",
    excerpt: "Из последнего сообщения",
    attachment: "Вложение",
    files:
      "Файлы сохранены в чате. Консультант отвечает на текстовые сообщения. Опишите, с какой задачей вам помочь.",
  },
  en: {
    greeting:
      "Hello! I can help you choose a product or service or find an order. What do you need?",
    catalog: "Catalog",
    orders: "My orders",
    back: "Back to the consultant",
    backText: "You're back with the consultant. How can I help?",
    emptyCatalog: "The catalog is empty.",
    emptyOrders: "You have no orders in this store yet.",
    orderMissing: "I couldn't find that order. Choose it from your orders.",
    order: "Order",
    open: "Open conversation",
    previous: "Previous",
    next: "Next",
    status: "Status",
    price: "Price",
    noPrice: "The price is currently unavailable.",
    noOrder: "Ordering this item in chat is currently unavailable.",
    resume: "Continue the conversation here.",
    support:
      "A member of the store team answers questions about this completed order here.",
    closed: "The conversation for this order is closed.",
    last: "Last message",
    earlier: "Earlier in the conversation",
    excerpt: "From the last message",
    attachment: "Attachment",
    files:
      "The files are saved in this chat. The consultant replies to text messages. Tell me what you'd like help with.",
  },
} as const;

function button(text: string, callback_data: string): IDialogButton {
  return { text, callback_data };
}

function menu(language: TDialogLanguage) {
  const copy = labels[language];
  return [
    [button(copy.catalog, "sf:catalog:0")],
    [button(copy.orders, "sf:orders:0")],
  ];
}

function pageButtons(
  language: TDialogLanguage,
  kind: "catalog" | "orders",
  page: number,
  count: number,
) {
  const copy = labels[language];
  const row: IDialogButton[] = [];
  if (page > 0) {
    row.push(button(copy.previous, `sf:${kind}:${page - 1}`));
  }
  if ((page + 1) * pageSize < count) {
    row.push(button(copy.next, `sf:${kind}:${page + 1}`));
  }
  return row.length ? [row] : [];
}

function orderTitle(
  conversation: IStorefrontConversation,
  language: TDialogLanguage,
) {
  const label = language === "ru" ? "Заказ №" : "Order #";
  return `${label}${conversation.orderId?.slice(0, 8)} · ${conversation.title}`;
}

function digest(turn: TStorefrontDialogTurn, replyToMessageId?: string) {
  let values: unknown[] = [turn.kind, turn.language];
  if (turn.kind === "text") {
    values = [...values, turn.threadId, turn.text.trim()];
    if (replyToMessageId) {
      values.push(replyToMessageId);
    }
  } else if (turn.kind === "button") {
    values = [...values, turn.threadId, turn.messageId, turn.value];
  }
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}

export class Service {
  constructor(private readonly subject: Subject) {}

  private get social() {
    return this.subject.modules.social;
  }

  async turn(
    customerId: string,
    turn: TStorefrontDialogTurn,
    ctx: IStorefrontDialogContext,
  ) {
    const key = `storefront-dialog:${customerId}:${ctx.storeId}:${turn.operationKey}`;
    const turnDigest = digest(turn, ctx.replyToMessageId);
    const [[saved], [savedInput]] = await Promise.all([
      this.social.message.find(criteria({ workReplyKey: key })),
      turn.kind === "text"
        ? this.social.message.find(
            criteria({
              variant: "customer-work",
              "metadata->>storefrontDialogInputKey": key,
            }),
          )
        : [],
    ]);
    const inputReceipt = savedInput?.metadata?.storefrontDialogTurn;
    if (savedInput) {
      const stored = customerWorkAttachments(savedInput);
      const incoming = await prepareCustomerWorkAttachments(ctx.files);
      if (
        inputReceipt?.turnDigest !== turnDigest ||
        !uuid.safeParse(inputReceipt?.taskId).success ||
        incoming.length !== stored.length ||
        incoming.some(
          (file, index) =>
            file.name !== stored[index].name ||
            customerWorkAttachmentDigest(file) !== stored[index].digest,
        )
      ) {
        throw new Error(
          "Conflict error. This request key belongs to another message",
        );
      }
    }
    if (saved) {
      const receipt = saved.metadata?.storefrontDialogTurn;
      if (
        saved.metadata?.storefrontDialog !== true ||
        receipt?.turnDigest !== turnDigest ||
        !uuid.safeParse(receipt?.taskId).success
      ) {
        throw new Error(
          "Conflict error. This request key belongs to another storefront action",
        );
      }
      const conversation = await ctx.resume(receipt.taskId);
      return { conversation };
    }
    const pendingReplyTaskId = uuid.safeParse(inputReceipt?.replyTaskId).data;
    if (savedInput && !pendingReplyTaskId) {
      const conversation = await ctx.resume(inputReceipt.taskId);
      if (turn.kind === "text" && conversation.status !== "closed") {
        if (!savedInput.sourceSystemId) {
          throw new Error(
            "Conflict error. The saved storefront message is unavailable",
          );
        }
        await this.subject.customerWork.postStorefrontDialogInput({
          customerId,
          conversation: {
            ...conversation,
            threadId:
              uuid.safeParse(inputReceipt.threadId).data ??
              conversation.threadId,
          },
          text: turn.text.trim(),
          sourceSystemId: savedInput.sourceSystemId,
          attachments: ctx.files,
          replyToMessageId: ctx.replyToMessageId,
          senderAccessToken: ctx.senderAccessToken,
          afterCommit: ctx.afterCommit,
          storefrontInputMetadata: {
            storefrontDialogInputKey: key,
            storefrontDialogTurn: inputReceipt,
          },
        });
      }
      return { conversation };
    }

    const current = savedInput
      ? await ctx.resume(inputReceipt.taskId)
      : await ctx.current();
    const replyTarget = pendingReplyTaskId
      ? await ctx.resume(pendingReplyTaskId)
      : undefined;
    const { language } = turn;
    const copy = labels[language];
    const publish = async (
      conversation: IStorefrontConversation,
      reply: IDialogReply,
    ) => {
      await ctx.select(conversation);
      if (turn.kind === "text" && !ctx.files.length && !savedInput) {
        const origin =
          current &&
          (current.status !== "closed" || current.threadVariant === "support")
            ? current
            : conversation;
        await this.subject.customerWork.postStorefrontDialogInput({
          customerId,
          conversation: origin,
          text: turn.text.trim(),
          sourceSystemId: ctx.sourceSystemId ?? `${key}:input`,
          attachments: [],
          afterCommit: ctx.afterCommit,
          navigation: true,
          storefrontInputMetadata: {
            storefrontDialogInputKey: key,
            storefrontDialogNavigation: true,
            storefrontDialogTurn: {
              taskId: origin.taskId,
              threadId: origin.threadId,
              turnDigest,
              replyTaskId: conversation.taskId,
            },
          },
        });
      }
      const message =
        await this.subject.customerWork.publishStorefrontDialogReply({
          customerId,
          conversation,
          workReplyKey: key,
          turnDigest,
          text: reply.text,
          interaction: { inline_keyboard: reply.buttons },
          ...(reply.productCardReference && {
            productCardReference: reply.productCardReference,
          }),
        });
      await ctx.onReply?.(conversation, message);
      return { conversation };
    };
    if (turn.kind === "start") {
      if (
        ctx.quietReopen &&
        current &&
        (current.orderId || current.status !== "closed")
      ) {
        const filter = criteria({
          variant: "customer-work",
          "metadata->>storefrontDialogThreadId": current.threadId,
        });
        const [previous] = await this.social.message.find({
          params: { ...filter.params, limit: 1 },
        });
        if (previous?.metadata?.storefrontDialog === true) {
          await ctx.select(current);
          return { conversation: current };
        }
      }
      if (current?.orderId) {
        const reply = await this.orderReply(customerId, current, language);
        return publish(current, reply);
      }
      const conversation = await this.consultation(ctx, current);
      return publish(conversation, {
        text: copy.greeting,
        buttons: menu(language),
      });
    }
    if (turn.kind === "button") {
      const origin = await this.buttonOrigin(customerId, turn, ctx);
      const productId =
        readStorefrontOrderCallback(turn.value) ??
        uuid.safeParse(
          turn.value.startsWith("sf:order:")
            ? turn.value.slice("sf:order:".length)
            : undefined,
        ).data;
      if (productId) {
        if (!isStorefrontConsultation(origin.task)) {
          throw new Error("Conflict error. This order action is unavailable");
        }
        const selectedSource =
          current?.taskId === origin.task.id &&
          current.threadId === origin.threadId;
        const repeatedSelection =
          Boolean(current?.orderId) &&
          origin.orderTasks?.[productId] === current?.taskId;
        if (!selectedSource && !repeatedSelection) {
          throw new Error(
            "Conflict error. This button belongs to a different conversation",
          );
        }
        const conversation = await ctx.order(
          productId,
          origin.task.id,
          turn.messageId,
        );
        const reply = await this.orderReply(customerId, conversation, language);
        return publish(conversation, reply);
      }
      if (
        current?.taskId !== origin.task.id ||
        current.threadId !== origin.threadId
      ) {
        throw new Error(
          "Conflict error. This button belongs to a different conversation",
        );
      }
      const [, action, value] = turn.value.split(":");
      if (action === "consult") {
        const conversation = await this.consultation(ctx, current);
        return publish(conversation, {
          text: copy.backText,
          buttons: menu(language),
        });
      }
      if (action === "catalog" || action === "orders") {
        const page = Number(value);
        const reply =
          action === "catalog"
            ? await this.catalogReply(ctx.storeId, page, language)
            : await this.ordersReply(ctx, page, language);
        return publish(current, reply);
      }
      if (action === "product" || action === "service") {
        const reply = await this.productReply(
          ctx.storeId,
          value,
          language,
          Boolean(ctx.telegram && !current.orderId),
        );
        return publish(current, reply);
      }
      if (action === "status" || action === "resume") {
        const target = await ctx.resume(value);
        if (!target.orderId) {
          throw new Error("Not Found error. The order is unavailable");
        }
        const reply = await this.orderReply(
          customerId,
          target,
          language,
          action === "status",
        );
        if (action === "status") {
          return publish(current, reply);
        }
        return publish(target, reply);
      }
      throw new Error("Conflict error. This storefront action is unavailable");
    }

    if (
      turn.threadId &&
      (!current || !(await this.acceptsThread(current, turn.threadId)))
    ) {
      throw new Error(
        "Conflict error. This message belongs to a different conversation",
      );
    }
    if (ctx.verifyThread && !current) {
      throw new Error(
        "Conflict error. This message belongs to a different conversation",
      );
    }
    if (current) {
      await ctx.verifyThread?.(current);
    }
    const text = turn.text.trim();
    const quotedProduct =
      current && ctx.replyToMessageId && !current.orderId
        ? await this.subject.customerWork.productFromCard(
            current.threadId,
            ctx.replyToMessageId,
          )
        : undefined;
    if (
      quotedProduct &&
      (!text || ctx.files.length || current?.status === "closed")
    ) {
      throw new Error(
        "Validation error. Reply to the product with a text question in an open consultation",
      );
    }
    const navigation =
      ctx.files.length || quotedProduct
        ? undefined
        : storefrontDialogIntent(text);
    if (navigation) {
      const conversation =
        replyTarget ?? (await this.consultation(ctx, current));
      if (navigation.kind === "back") {
        return publish(conversation, {
          text: copy.backText,
          buttons: menu(language),
        });
      }
      if (navigation.kind === "catalog") {
        const reply = await this.catalogReply(ctx.storeId, 0, language);
        return publish(conversation, reply);
      }
      if (navigation.kind === "orders") {
        const reply = await this.ordersReply(ctx, 0, language);
        return publish(conversation, reply);
      }
      const orders = await this.ownedOrders(ctx);
      const reference = navigation.reference;
      const matches = reference
        ? orders.filter(
            ({ orderId }) =>
              orderId?.startsWith(reference) ||
              (reference.length === 8 && orderId?.endsWith(reference)),
          )
        : orders.filter(({ taskId }) => taskId === current?.taskId);
      const [target] =
        matches.length === 1
          ? matches
          : orders.length === 1 && !reference
            ? orders
            : [];
      if (!target) {
        const reply = await this.ordersReply(ctx, 0, language);
        return publish(conversation, {
          ...reply,
          text: reference
            ? `${copy.orderMissing}\n\n${reply.text}`
            : reply.text,
        });
      }
      const reply = await this.orderReply(customerId, target, language, true);
      return publish(conversation, reply);
    }
    if (!text && !ctx.files.length) {
      throw new Error("Validation error. Send a message or attach a file");
    }
    const conversation =
      replyTarget ??
      (current?.orderId ? current : await this.consultation(ctx, current));
    await ctx.select(conversation);
    if (!savedInput) {
      await this.subject.customerWork.postStorefrontDialogInput({
        customerId,
        conversation,
        text,
        sourceSystemId: ctx.sourceSystemId ?? `${key}:input`,
        attachments: ctx.files,
        replyToMessageId: ctx.replyToMessageId,
        senderAccessToken: ctx.senderAccessToken,
        afterCommit: ctx.afterCommit,
        storefrontInputMetadata: {
          storefrontDialogInputKey: key,
          storefrontDialogTurn: {
            taskId: conversation.taskId,
            threadId: conversation.threadId,
            turnDigest,
            ...(ctx.files.length &&
              !conversation.orderId && {
                replyTaskId: conversation.taskId,
              }),
          },
        },
      });
    }
    if (ctx.files.length && !conversation.orderId) {
      return publish(conversation, {
        text: copy.files,
        buttons: menu(language),
      });
    }
    return { conversation };
  }

  private async consultation(
    ctx: IStorefrontDialogContext,
    current?: IStorefrontConversation,
  ) {
    if (current && !current.orderId && current.status !== "closed") {
      return current;
    }
    const conversation = await ctx.openConsultation();
    return conversation;
  }

  private async acceptsThread(
    conversation: IStorefrontConversation,
    threadId: string,
  ) {
    if (conversation.threadId === threadId) {
      return true;
    }
    if (conversation.threadVariant !== "support") {
      return false;
    }
    const primary = await this.social.chatsToCrmModuleTasks.forThread(
      threadId,
      conversation.chatId,
    );
    return primary?.crmModuleTaskId === conversation.taskId;
  }

  private async buttonOrigin(
    customerId: string,
    turn: TDialogButtonTurn,
    ctx: IStorefrontDialogContext,
  ) {
    const { messageId } = turn;
    const [message, threads, chats] = await Promise.all([
      this.social.message.findById({ id: messageId }),
      this.social.threadsToMessages.find(criteria({ messageId })),
      this.social.chatsToMessages.find(criteria({ messageId })),
    ]);
    if (!message || threads.length !== 1 || chats.length !== 1) {
      throw new Error("Not Found error. The storefront message is unavailable");
    }
    const [{ threadId }] = threads;
    const [{ chatId }] = chats;
    const rows =
      readStorefrontDialogButtons(message) ??
      readStorefrontOrderButtons(message);
    if (
      (turn.threadId !== undefined && turn.threadId !== threadId) ||
      !rows?.some((row) =>
        row.some(({ callback_data }) => callback_data === turn.value),
      )
    ) {
      throw new Error("Conflict error. This button is unavailable");
    }
    const placement = await this.social.chatsToCrmModuleTasks.forThread(
      threadId,
      chatId,
    );
    const task = placement
      ? await this.subject.modules.crm.task.findById({
          id: placement.crmModuleTaskId,
        })
      : (
          await this.subject.customerWork.orderSupport.taskForThread(
            threadId,
            chatId,
          )
        )?.task;
    if (
      !task ||
      task.customerId !== customerId ||
      task.storeId !== ctx.storeId
    ) {
      throw new Error("Not Found error. The storefront message is unavailable");
    }
    const source = await ctx.resume(task.id);
    if (
      source.chatId !== chatId ||
      !(await this.acceptsThread(source, threadId))
    ) {
      throw new Error("Not Found error. The storefront message is unavailable");
    }
    await ctx.verifyThread?.({ ...source, chatId, threadId });
    return {
      threadId,
      task,
      orderTasks: message.metadata?.storefrontOrderTasks,
    };
  }

  private async catalogReply(
    storeId: string,
    page: number,
    language: TDialogLanguage,
  ): Promise<IDialogReply> {
    const copy = labels[language];
    const { products } = await this.subject.storefront.catalogForStore(storeId);
    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      (page > 0 && page * pageSize >= products.length)
    ) {
      throw new Error("Conflict error. This catalog page is unavailable");
    }
    const items = products.slice(page * pageSize, (page + 1) * pageSize);
    return {
      text: items.length ? copy.catalog : copy.emptyCatalog,
      buttons: [
        ...items.map(({ title, slug, productId }) => [
          button(
            getLocalizedText(title, language, slug),
            `sf:product:${productId}`,
          ),
        ]),
        ...pageButtons(language, "catalog", page, products.length),
        [button(copy.back, "sf:consult")],
      ],
    };
  }

  private async productReply(
    storeId: string,
    productId: string,
    language: TDialogLanguage,
    telegram: boolean,
  ): Promise<IDialogReply> {
    const copy = labels[language];
    const { products } = await this.subject.storefront.catalogForStore(storeId);
    const product = products.find((entry) => entry.productId === productId);
    if (!product) {
      throw new Error("Not Found error. The product is unavailable");
    }
    const title = getLocalizedText(product.title, language, product.slug);
    const description = getLocalizedProfilePlainText(
      product.description,
      language,
    );
    const price = getLocalizedText(product.pricingLabel, language, "");
    const text = [
      title,
      description,
      price ? `${copy.price}: ${price}` : copy.noPrice,
      !product.order && copy.noOrder,
      telegram &&
        product.consultation &&
        (language === "ru"
          ? "Чтобы задать вопрос об этом товаре, ответьте на это сообщение."
          : "Reply to this message to ask about this product."),
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      text,
      ...(product.consultation && {
        productCardReference: { storeId, productId, offerId: product.offerId },
      }),
      buttons: [
        ...(product.order
          ? [[button(`${copy.order} · ${title}`, `sf:order:${productId}`)]]
          : []),
        [button(copy.catalog, "sf:catalog:0")],
      ],
    };
  }

  private async ownedOrders(ctx: IStorefrontDialogContext) {
    const items = await ctx.orders();
    return items.filter(
      ({ storeId, orderId }) => storeId === ctx.storeId && Boolean(orderId),
    );
  }

  private async ordersReply(
    ctx: IStorefrontDialogContext,
    page: number,
    language: TDialogLanguage,
  ): Promise<IDialogReply> {
    const copy = labels[language];
    const orders = await this.ownedOrders(ctx);
    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      (page > 0 && page * pageSize >= orders.length)
    ) {
      throw new Error("Conflict error. This order list page is unavailable");
    }
    const items = orders.slice(page * pageSize, (page + 1) * pageSize);
    const rows = await Promise.all(
      items.map(async (item) => {
        const status = await this.orderStatus(item, language);
        const text = [orderTitle(item, language), status]
          .filter(Boolean)
          .join(" · ");
        return [button(text, `sf:status:${item.taskId}`)];
      }),
    );
    return {
      text: items.length ? copy.orders : copy.emptyOrders,
      buttons: [
        ...rows,
        ...pageButtons(language, "orders", page, orders.length),
        [button(copy.back, "sf:consult")],
      ],
    };
  }

  private async orderStatus(
    conversation: IStorefrontConversation,
    language: TDialogLanguage,
  ) {
    if (!conversation.orderId) {
      return;
    }
    const { order } = this.subject.modules.ecommerce;
    const [saved, work] = await Promise.all([
      order.findById({ id: conversation.orderId }),
      order.work.findByOrder(conversation.orderId),
    ]);
    if (!saved) {
      return;
    }
    return orderStatusLabel(
      orderDisplayStatus(saved.status, work?.state),
      language,
    );
  }

  private async orderReply(
    customerId: string,
    conversation: IStorefrontConversation,
    language: TDialogLanguage,
    preview = false,
  ): Promise<IDialogReply> {
    const copy = labels[language];
    const [status, [last, ...earlier]] = await Promise.all([
      this.orderStatus(conversation, language),
      preview
        ? []
        : this.subject.customerWork.recentStorefrontOrderMessages(
            customerId,
            conversation,
          ),
    ]);
    if (!status) {
      throw new Error("Not Found error. The order is unavailable");
    }
    const lines = [
      orderTitle(conversation, language),
      `${copy.status}: ${status}`,
    ];
    if (preview) {
      return {
        text: lines.join("\n"),
        buttons: [
          [button(copy.open, `sf:resume:${conversation.taskId}`)],
          [button(copy.orders, "sf:orders:0")],
        ],
      };
    }
    if (earlier.length) {
      const notes = earlier.toReversed().map(({ text }) => {
        const note = text?.replace(/\s+/gu, " ") || copy.attachment;
        return `• ${note.length > 180 ? `${note.slice(0, 180).trimEnd()}…` : note}`;
      });
      lines.push(`\n${copy.earlier}:\n${notes.join("\n")}`);
    }
    if (last) {
      const quote = last.text || copy.attachment;
      const limit = 700;
      const text =
        quote.length > limit ? `${quote.slice(0, limit).trimEnd()}…` : quote;
      lines.push(
        `\n${quote.length > limit ? copy.excerpt : copy.last}:\n${text}`,
      );
    }
    const followUp =
      conversation.threadVariant === "support"
        ? copy.support
        : conversation.status === "closed"
          ? copy.closed
          : copy.resume;
    lines.push(`\n${followUp}`);
    return {
      text: lines.join("\n"),
      buttons: [[button(copy.back, "sf:consult")]],
    };
  }
}
