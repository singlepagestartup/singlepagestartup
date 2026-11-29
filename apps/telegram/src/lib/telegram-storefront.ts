import {
  conversations,
  createConversation,
  type ConversationFlavor,
} from "@grammyjs/conversations";
import { Menu, type MenuRange } from "@grammyjs/menu";
import {
  type Bot,
  type Context,
  type NextFunction,
  type SessionFlavor,
  session,
} from "grammy";
import { v5 as uuidV5 } from "uuid";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/server";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import {
  readStorefrontOrderCallback,
  storefrontOrderCallbackPrefix,
  type IAgentServicesCatalog,
  type IAgentServicesConversation,
  type IAgentServicesService,
  type TAgentServicesCommand,
  type TAgentServicesTitle,
} from "@sps/rbac/models/subject/sdk/model/src/lib/agent-services";

type TMenuCommand = Exclude<
  TAgentServicesCommand,
  { operation: "order-recommendation" }
>;

type TScreen =
  | { kind: "home"; consultation?: boolean }
  | { kind: "categories"; catalog: IAgentServicesCatalog; page: number }
  | {
      kind: "services";
      catalog: IAgentServicesCatalog;
      categoryId?: string;
      page: number;
    }
  | {
      kind: "service";
      catalog: IAgentServicesCatalog;
      service: IAgentServicesService;
      categoryId?: string;
      page: number;
    }
  | {
      kind: "conversations";
      orders: boolean;
      items: IAgentServicesConversation[];
      page: number;
    }
  | { kind: "active"; taskId: string; title: string; order: boolean };

interface IStorefrontSession {
  screen: TScreen;
}

export type TelegramStorefrontContext = ConversationFlavor<
  Context & SessionFlavor<IStorefrontSession>
>;

interface IHandlers {
  messageData(ctx: Context): Promise<{
    description: string;
    sourceSystemId: string;
    files?: File[];
  }>;
  logError(error: unknown): void;
}

const menuId = "sps-store";
const conversationId = "storefront-work";
const pageSize = 6;

export const telegramStorefrontCommands = [
  { command: "start", description: "Открыть витрину" },
  { command: "catalog", description: "Посмотреть услуги" },
  {
    command: "conversations",
    description: "Открыть мои заказы и консультации",
  },
  { command: "exit", description: "Выйти из текущего диалога" },
];

const english = {
  home: "I’m the store consultant. Ask me about our services or browse the catalog.",
  catalog: "Catalog",
  all: "All services",
  chooseCategory: "Choose a category or see all services.",
  chooseService: "Choose a service.",
  emptyCatalog: "There are no services in this category yet.",
  ask: "Ask a question",
  order: "Order",
  orders: "My orders",
  consultations: "My consultations",
  chooseOrder: "Choose an order to continue.",
  emptyOrders: "You have no orders yet.",
  chooseConversation: "Choose a consultation to continue.",
  emptyConversations: "You have no consultations yet.",
  back: "Back",
  homeButton: "Main menu",
  exit: "Exit conversation",
  exited:
    "You’ve left the conversation. Send a message to ask the store consultant a new question.",
  active: "Send a text message. To leave, use /exit.",
  activeOrder: "Send a message or attach a file. To leave, use /exit.",
  unsupported: "Send a text message, photo, or file.",
  selectFirst:
    "Open an order to send a file, or send a text message to ask the store consultant a question.",
  staleReply:
    "That message is from another conversation. Open the matching order or consultation to reply.",
  textOnly: "Send your question as a text message.",
  orderUnavailable:
    "This order button is unavailable. Open /catalog to choose a service.",
  unavailable: "That action could not be completed. Try again in a moment.",
};

const russian: typeof english = {
  home: "Я консультант магазина. Помогу разобраться в услугах и выбрать подходящую.",
  catalog: "Каталог",
  all: "Все услуги",
  chooseCategory: "Выберите категорию или откройте все услуги.",
  chooseService: "Выберите услугу.",
  emptyCatalog: "В этой категории пока нет услуг.",
  ask: "Задать вопрос",
  order: "Заказать",
  orders: "Мои заказы",
  consultations: "Мои консультации",
  chooseOrder: "Выберите заказ, к которому хотите вернуться.",
  emptyOrders: "У вас пока нет заказов.",
  chooseConversation: "Выберите консультацию, которую хотите продолжить.",
  emptyConversations: "У вас пока нет консультаций.",
  back: "Назад",
  homeButton: "Главное меню",
  exit: "Выйти из диалога",
  exited:
    "Вы вышли из диалога. Напишите сообщение, чтобы задать вопрос консультанту магазина.",
  active: "Напишите сообщение. Для выхода нажмите /exit.",
  activeOrder:
    "Напишите сообщение или прикрепите файл. Для выхода нажмите /exit.",
  unsupported: "Отправьте текст, фото или файл.",
  selectFirst:
    "Чтобы отправить файл, откройте заказ. Вопрос консультанту можно отправить текстом.",
  staleReply:
    "Чтобы ответить на это сообщение, откройте его заказ или консультацию.",
  textOnly: "Отправьте вопрос текстовым сообщением.",
  orderUnavailable: "Эта кнопка заказа недоступна. Выберите услугу в /catalog.",
  unavailable: "Не удалось выполнить действие. Попробуйте ещё раз чуть позже.",
};

function isBotCommand(ctx: Context) {
  return (
    ctx.message?.entities?.some(
      ({ type, offset }) => type === "bot_command" && offset === 0,
    ) === true
  );
}

function isRussian(ctx: Context) {
  return Boolean(ctx.from?.language_code?.startsWith("ru"));
}

function labels(ctx: Context) {
  return isRussian(ctx) ? russian : english;
}

function localized(
  ctx: Context,
  values: TAgentServicesTitle | null | undefined,
) {
  const language = isRussian(ctx) ? "ru" : "en";
  return values?.[language] || values?.ru || values?.en || "";
}

function buttonLabel(title: string) {
  return title.replace(/\s+/g, " ").trim().slice(0, 65);
}

function conversationTitle(title: string, reference: string) {
  return `${title.slice(0, 52)} · ${reference.slice(-8)}`;
}

function identity(ctx: Context) {
  const chat = ctx.chat;
  const from = ctx.from;
  if (
    !RBAC_SECRET_KEY ||
    chat?.type !== "private" ||
    !from ||
    from.is_bot ||
    from.id !== chat.id
  ) {
    throw new Error("Telegram storefront requires a private customer update");
  }
  return { fromId: from.id, chatId: chat.id, secret: RBAC_SECRET_KEY };
}

function screenText(ctx: TelegramStorefrontContext) {
  const text = labels(ctx);
  const screen = ctx.session.screen;
  if (screen.kind === "categories") {
    return text.chooseCategory;
  }
  if (screen.kind === "services") {
    return screen.catalog.services.some(
      (service) =>
        !screen.categoryId || service.categoryIds.includes(screen.categoryId),
    )
      ? text.chooseService
      : text.emptyCatalog;
  }
  if (screen.kind === "service") {
    const title = localized(ctx, screen.service.title) || screen.service.slug;
    const description = localized(ctx, screen.service.description);
    const price = localized(ctx, screen.service.pricingLabel);
    return [title, price, description]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 3800);
  }
  if (screen.kind === "conversations") {
    if (screen.orders) {
      return screen.items.length ? text.chooseOrder : text.emptyOrders;
    }
    return screen.items.length
      ? text.chooseConversation
      : text.emptyConversations;
  }
  if (screen.kind === "active") {
    return [screen.title, screen.order ? text.activeOrder : text.active]
      .filter(Boolean)
      .join("\n\n");
  }
  return text.home;
}

function menuState(ctx: TelegramStorefrontContext) {
  const screen = ctx.session.screen;
  if (screen.kind === "categories") {
    return [
      screen.kind,
      screen.page,
      ...screen.catalog.categories.map(({ id }) => id),
    ];
  }
  if (screen.kind === "services") {
    return [
      screen.kind,
      screen.page,
      screen.categoryId,
      ...screen.catalog.services.map(({ productId }) => productId),
    ];
  }
  if (screen.kind === "service") {
    return [
      screen.kind,
      screen.service.productId,
      screen.service.consultation,
      screen.service.order,
    ];
  }
  if (screen.kind === "conversations") {
    return [
      screen.kind,
      screen.page,
      screen.orders,
      ...screen.items.map(({ taskId }) => taskId),
    ];
  }
  if (screen.kind === "active") {
    return [screen.kind, screen.taskId, screen.order];
  }
  return [screen.kind, screen.consultation];
}

function pageRange<T>(items: T[], page: number) {
  return items.slice(page * pageSize, (page + 1) * pageSize);
}

export function installTelegramStorefront(
  bot: Bot<TelegramStorefrontContext>,
  handlers: IHandlers,
) {
  const pending = new Map<number, Promise<void>>();
  const privateChat = bot
    .chatType("private")
    .filter(
      (ctx) =>
        ctx.from?.id === ctx.chat.id &&
        !ctx.from.is_bot &&
        ((Boolean(ctx.message) && !ctx.message?.successful_payment) ||
          ctx.callbackQuery?.data?.startsWith(menuId + "/") === true ||
          ctx.callbackQuery?.data?.startsWith(storefrontOrderCallbackPrefix) ===
            true),
    );

  privateChat.use(async (ctx, next) => {
    const chatId = ctx.chat.id;
    const previous = pending.get(chatId);
    let release = () => {};
    const update = new Promise<void>((resolve) => {
      release = resolve;
    });
    pending.set(chatId, update);
    await previous;
    try {
      await next();
    } catch (error) {
      handlers.logError(error);
      await ctx.reply(labels(ctx).unavailable);
    } finally {
      release();
      if (pending.get(chatId) === update) {
        pending.delete(chatId);
      }
    }
  });
  privateChat.use(
    session({
      initial: (): IStorefrontSession => ({ screen: { kind: "home" } }),
    }),
  );
  privateChat.use(conversations<TelegramStorefrontContext, Context>());

  const menu = new Menu<TelegramStorefrontContext>(menuId, {
    fingerprint: (ctx) => JSON.stringify(menuState(ctx)),
    onMenuOutdated: async (ctx) => {
      await ctx.answerCallbackQuery();
      await start(ctx);
    },
  });

  async function show(
    ctx: TelegramStorefrontContext,
    screen: TScreen,
    text?: string,
  ) {
    ctx.session.screen = screen;
    await ctx.reply(text ?? screenText(ctx), { reply_markup: menu });
  }

  async function catalog(ctx: TelegramStorefrontContext) {
    const results = await subjectApi.telegramStorefront({
      ...identity(ctx),
      operation: { action: "catalog" },
    });
    if (results.categories.length) {
      await show(ctx, { kind: "categories", catalog: results, page: 0 });
      return;
    }
    await show(ctx, { kind: "services", catalog: results, page: 0 });
  }

  async function list(ctx: TelegramStorefrontContext, orders = true) {
    const { items } = await subjectApi.telegramStorefront({
      ...identity(ctx),
      operation: { action: "conversations" },
    });
    await show(ctx, {
      kind: "conversations",
      orders,
      items: items.filter(({ orderId }) => Boolean(orderId) === orders),
      page: 0,
    });
  }

  async function changeSelection(
    ctx: TelegramStorefrontContext,
    command: TMenuCommand,
  ) {
    const { view } = await subjectApi.telegramStorefront({
      ...identity(ctx),
      operation: { action: "command", command },
    });
    await showSelection(ctx, view);
  }

  async function showSelection(
    ctx: TelegramStorefrontContext,
    view?: ICustomerWorkView,
  ) {
    await ctx.conversation.exit(conversationId);
    if (view) {
      const title =
        localized(ctx, view.productTitle) || view.workflow?.title || "";
      await show(ctx, {
        kind: "active",
        taskId: view.taskId,
        title: conversationTitle(title, view.orderId ?? view.taskId),
        order: Boolean(view.orderId),
      });
      if (!view.discussionOnly && view.status !== "closed") {
        await ctx.conversation.enter(conversationId);
      }
      return;
    }
    const storefront = await subjectApi.telegramStorefront({
      ...identity(ctx),
      operation: { action: "catalog" },
    });
    await show(
      ctx,
      { kind: "home", consultation: storefront.consultation },
      labels(ctx).exited,
    );
  }

  async function start(ctx: TelegramStorefrontContext) {
    const authorization = identity(ctx);
    const [{ items, selectedTaskId }, storefront] = await Promise.all([
      subjectApi.telegramStorefront({
        ...authorization,
        operation: { action: "conversations" },
      }),
      subjectApi.telegramStorefront({
        ...authorization,
        operation: { action: "catalog" },
      }),
    ]);
    const selected = items.find(({ taskId }) => taskId === selectedTaskId);
    if (selected) {
      await show(ctx, {
        kind: "active",
        taskId: selected.taskId,
        title: conversationTitle(
          selected.title,
          selected.orderId ?? selected.taskId,
        ),
        order: Boolean(selected.orderId),
      });
      return;
    }
    await show(ctx, { kind: "home", consultation: storefront.consultation });
  }

  async function sendCurrentMessage(ctx: TelegramStorefrontContext) {
    const { description, sourceSystemId, files } =
      await handlers.messageData(ctx);
    if (!description.trim() && !files?.length) {
      await ctx.reply(labels(ctx).unsupported);
      return;
    }
    const original = ctx.message?.reply_to_message;
    const repliedToSelf = original?.from?.id === ctx.from?.id;
    const originalId = original?.message_id.toString();
    const { selected, duplicate, staleReply, consultationTextOnly } =
      await subjectApi.telegramStorefront({
        ...identity(ctx),
        operation: {
          action: "message",
          messageId: sourceSystemId,
          text: description,
          replyToMessageId: repliedToSelf ? undefined : originalId,
          replyToCustomerMessageId: repliedToSelf ? originalId : undefined,
          files,
        },
      });
    if (duplicate) {
      return;
    }
    if (staleReply) {
      await ctx.reply(labels(ctx).staleReply);
      return;
    }
    if (consultationTextOnly) {
      await ctx.reply(labels(ctx).textOnly);
      return;
    }
    if (!selected) {
      await ctx.reply(labels(ctx).selectFirst);
      return;
    }
    if (ctx.session.screen.kind !== "active") {
      await show(ctx, {
        kind: "active",
        taskId: selected.taskId,
        title: conversationTitle(
          selected.title,
          selected.orderId ?? selected.taskId,
        ),
        order: Boolean(selected.orderId),
      });
    }
  }

  async function acceptUpdate(ctx: TelegramStorefrontContext) {
    if (isBotCommand(ctx)) {
      await start(ctx);
      return;
    }
    await sendCurrentMessage(ctx);
  }

  function selectOffer(
    ctx: TelegramStorefrontContext,
    operation: "open-consultation" | "order-service",
    productId?: string,
  ) {
    const operationKey = uuidV5(
      `telegram-storefront:${ctx.me.id}:${ctx.update.update_id}`,
      uuidV5.URL,
    );
    if (operation === "order-service" && productId) {
      return changeSelection(ctx, { operation, productId, operationKey });
    }
    return changeSelection(ctx, {
      operation: "open-consultation",
      productId,
      operationKey,
    });
  }

  function pagination(
    range: MenuRange<TelegramStorefrontContext>,
    screen: Extract<
      TScreen,
      { page: number; kind: "categories" | "services" | "conversations" }
    >,
    count: number,
  ) {
    if (screen.page > 0) {
      range.text("‹", (ctx) => show(ctx, { ...screen, page: screen.page - 1 }));
    }
    if ((screen.page + 1) * pageSize < count) {
      range.text("›", (ctx) => show(ctx, { ...screen, page: screen.page + 1 }));
    }
    range.row();
  }

  menu.dynamic((ctx, range) => {
    const screen = ctx.session.screen;
    const text = labels(ctx);
    if (screen.kind === "categories") {
      range
        .text(text.all, (button) =>
          show(button, {
            kind: "services",
            catalog: screen.catalog,
            page: 0,
          }),
        )
        .row();
      for (const category of pageRange(
        screen.catalog.categories,
        screen.page,
      )) {
        range
          .text(
            buttonLabel(localized(ctx, category.title) || category.slug),
            (button) =>
              show(button, {
                kind: "services",
                catalog: screen.catalog,
                categoryId: category.id,
                page: 0,
              }),
          )
          .row();
      }
      pagination(range, screen, screen.catalog.categories.length);
    } else if (screen.kind === "services") {
      const services = screen.catalog.services.filter(
        (service) =>
          !screen.categoryId || service.categoryIds.includes(screen.categoryId),
      );
      for (const service of pageRange(services, screen.page)) {
        range
          .text(
            buttonLabel(localized(ctx, service.title) || service.slug),
            (button) => show(button, { ...screen, kind: "service", service }),
          )
          .row();
      }
      pagination(range, screen, services.length);
      if (screen.catalog.categories.length) {
        range.text(text.back, catalog).row();
      }
    } else if (screen.kind === "service") {
      const { service, ...parent } = screen;
      if (service.consultation) {
        range
          .text(text.ask, (button) =>
            selectOffer(button, "open-consultation", service.productId),
          )
          .row();
      }
      if (service.order) {
        range
          .text(text.order, (button) =>
            selectOffer(button, "order-service", service.productId),
          )
          .row();
      }
      range
        .text(text.back, (button) =>
          show(button, { ...parent, kind: "services" }),
        )
        .row();
    } else if (screen.kind === "conversations") {
      for (const item of pageRange(screen.items, screen.page)) {
        range
          .text(
            buttonLabel(
              conversationTitle(item.title, item.orderId ?? item.taskId),
            ),
            (button) =>
              changeSelection(button, {
                operation: "resume",
                taskId: item.taskId,
              }),
          )
          .row();
      }
      pagination(range, screen, screen.items.length);
      const otherList = screen.orders ? text.consultations : text.orders;
      range.text(otherList, (button) => list(button, !screen.orders)).row();
    }

    if (screen.kind === "home" || screen.kind === "active") {
      range
        .text(text.catalog, catalog)
        .row()
        .text(text.orders, (button) => list(button))
        .row();
    } else {
      range.text(text.homeButton, start).row();
    }
    if (screen.kind === "home" && screen.consultation) {
      range
        .text(text.ask, (button) => selectOffer(button, "open-consultation"))
        .row();
    }
    if (screen.kind === "active") {
      range.text(text.exit, (button) =>
        changeSelection(button, { operation: "exit" }),
      );
    }
    return range;
  });

  privateChat.use(
    createConversation<TelegramStorefrontContext, Context>(
      async (conversation) => {
        await conversation.waitUntil(
          (ctx) => Boolean(ctx.message) && !isBotCommand(ctx),
        );
        await conversation.external(sendCurrentMessage);
      },
      { id: conversationId, parallel: true },
    ),
  );
  privateChat.use(menu);
  privateChat.command("start", start);
  privateChat.command("catalog", catalog);
  privateChat.command("conversations", (ctx) => list(ctx));
  privateChat.command("exit", (ctx) =>
    changeSelection(ctx, { operation: "exit" }),
  );
  privateChat.on("message", async (ctx) => {
    await acceptUpdate(ctx);
  });
  privateChat.on("callback_query:data", async (ctx, next: NextFunction) => {
    if (ctx.callbackQuery.data.startsWith(storefrontOrderCallbackPrefix)) {
      const { data, message } = ctx.callbackQuery;
      const productId = readStorefrontOrderCallback(data);
      let view: ICustomerWorkView | undefined;
      if (
        productId &&
        message?.date &&
        "from" in message &&
        message.from?.id === ctx.me.id
      ) {
        try {
          const result = await subjectApi.telegramStorefront({
            ...identity(ctx),
            operation: {
              action: "order-recommendation",
              productId,
              telegramMessageId: String(message.message_id),
            },
          });
          view = result.view;
        } catch (error) {
          handlers.logError(error);
        }
      }
      if (!view) {
        await ctx.answerCallbackQuery({
          text: labels(ctx).orderUnavailable,
          show_alert: true,
        });
        return;
      }
      try {
        await ctx.answerCallbackQuery();
      } catch (error) {
        handlers.logError(error);
      }
      await showSelection(ctx, view);
      return;
    }
    if (ctx.callbackQuery.data.startsWith(menuId + "/")) {
      await ctx.answerCallbackQuery();
      await start(ctx);
      return;
    }
    await next();
  });
}
