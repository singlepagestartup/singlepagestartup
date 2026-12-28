import { z } from "zod";
import { getLocalizedText } from "@sps/shared-utils/localized-text";
import {
  executionReplyReference,
  type ICustomerWorkView,
} from "./customer-work";

export const storefrontConsultationPrefix = "agent-services-consultation:";
export const storefrontOrderCallbackPrefix = "svc:order:";
export const storefrontDialogCallbackPrefix = "sf:";
export const storefrontOrderButtonsMetadataKey = "storefrontOrderButtons";

export const storefrontChatCommands = [
  {
    command: "exit",
    ru: "Вернуться к консультанту",
    en: "Return to the consultant",
  },
  { command: "catalog", ru: "Открыть каталог", en: "Browse the catalog" },
  { command: "orders", ru: "Показать мои заказы", en: "Show my orders" },
  { command: "status", ru: "Узнать статус заказа", en: "Check order status" },
] as const;

function storefrontSlashCommand(text: string) {
  const value = text.trim().toLowerCase();
  return storefrontChatCommands.find(({ command }) => value === `/${command}`)
    ?.command;
}

interface IDialogIntent {
  kind: "catalog" | "orders" | "back" | "status";
  reference?: string;
}

export function storefrontDialogIntent(
  text: string,
): IDialogIntent | undefined {
  const command = storefrontSlashCommand(text);
  if (command) {
    return { kind: command === "exit" ? "back" : command };
  }
  const value = text
    .trim()
    .toLowerCase()
    .replace(/^[\/]+|[.!?]+$/gu, "")
    .replace(/\s+/gu, " ")
    .replace(
      /^(?:пожалуйста,?|please,?|can you|could you) |(?:,? пожалуйста|,? please)$/gu,
      "",
    );
  if (
    /^(?:каталог(?: товаров| услуг)?|(?:покажи(?:те)? |открой(?:те)? )(?:мне )?(?:каталог(?: товаров| услуг)?|товары|услуги)|(?:товары|услуги)|какие (?:у вас (?:есть )?(?:товары|услуги)|(?:товары|услуги) у вас есть|есть (?:товары|услуги))|catalog(?:ue)?|products|services|show (?:me )?(?:the )?(?:(?:product|service) )?(?:catalog(?:ue)?|products|services)|what (?:products|services) do you (?:have|offer))$/u.test(
      value,
    )
  ) {
    return { kind: "catalog" };
  }
  if (
    /^(?:мои заказы|заказы|(?:покажи(?:те)? |открой(?:те)? )(?:мои )?заказы|какие у меня (?:есть )?заказы|какие заказы у меня есть|список заказов|orders|my orders|what orders do i have|(?:list|show) (?:me )?(?:my )?orders)$/u.test(
      value,
    )
  ) {
    return { kind: "orders" };
  }
  if (
    /^(?:выйти(?: из заказа)?|к консультанту|назад к консультанту|главное меню|выход|exit(?: order)?|back to (?:the )?consultant|menu)$/u.test(
      value,
    )
  ) {
    return { kind: "back" };
  }
  const status =
    /^(?:статус (?:моего )?заказа|что с (?:моим )?заказом|order status|(?:what(?:'s| is) the )?status of (?:my |the )?order|where is my order)(?:\s*[#№]?([\da-f-]{8,36}))?$/u.exec(
      value,
    );
  if (status) {
    return { kind: "status", reference: status[1] };
  }
  return undefined;
}

const storefrontOrderButtonLimit = 2;
const storefrontOrderCallbackButton = z.object({
  text: z.string().trim().min(1),
  callback_data: z.string(),
});
const storefrontOrderKeyboard = z.object({
  inline_keyboard: z
    .array(z.tuple([storefrontOrderCallbackButton]))
    .min(1)
    .max(storefrontOrderButtonLimit),
});

export interface IStorefrontOrderButton {
  text: string;
  callback_data: string;
  productId: string;
}

interface IStorefrontOrderMessage {
  variant: string;
  workReplyKey?: string | null;
  metadata?: Record<string, unknown> | null;
  interaction?: unknown;
}

export type TStorefrontChannel = "web" | "telegram";
export type TStorefrontTitle = Record<string, string | undefined>;

export interface IStorefrontCategory {
  id: string;
  slug: string;
  title: TStorefrontTitle;
}

export interface IStorefrontProduct {
  configurationKey?: string;
  kind: string;
  productId: string;
  offerId: string;
  slug: string;
  title: TStorefrontTitle;
  description?: TStorefrontTitle;
  pricingLabel?: TStorefrontTitle;
  categoryIds: string[];
  consultation: boolean;
  order: boolean;
}

export interface IStorefrontCatalog {
  storeId: string;
  categories: IStorefrontCategory[];
  products: IStorefrontProduct[];
  consultation: boolean;
}

export interface IStorefrontConversation {
  storeId: string;
  taskId: string;
  chatId: string;
  threadId: string;
  threadVariant?: "support";
  title: string;
  status: ICustomerWorkView["status"];
  orderId?: string;
  productId?: string;
}

export interface IStorefrontConversations {
  items: IStorefrontConversation[];
  selectedTaskId?: string;
}

const dialogInput = z.object({
  operationKey: z.uuid(),
  language: z.enum(["ru", "en"]),
});

export const storefrontDialogTurnSchema = z.discriminatedUnion("kind", [
  dialogInput.extend({ kind: z.literal("start") }).strict(),
  dialogInput
    .extend({
      kind: z.literal("text"),
      text: z.string().max(8000),
      threadId: z.uuid().optional(),
    })
    .strict(),
  dialogInput
    .extend({
      kind: z.literal("button"),
      messageId: z.uuid(),
      value: z.string().min(1).max(64),
      threadId: z.uuid().optional(),
    })
    .strict(),
]);
export type TStorefrontDialogTurn = z.infer<typeof storefrontDialogTurnSchema>;

export const storefrontStoreSchema = z.union([
  z.literal("primary"),
  z.uuid().toLowerCase(),
]);
export const storefrontOpenConsultationSchema = z
  .object({
    operationKey: z.uuid(),
    productId: z.uuid().optional(),
  })
  .strict();
export const storefrontOrderProductSchema = z
  .object({ operationKey: z.uuid() })
  .strict();

export function storefrontDialogProduct(value: string) {
  return (
    readStorefrontOrderCallback(value) ??
    z
      .uuid()
      .safeParse(
        value.startsWith("sf:order:")
          ? value.slice("sf:order:".length)
          : undefined,
      )
      .data?.toLowerCase()
  );
}

export const storefrontDialogSchema = z
  .object({
    turn: storefrontDialogTurnSchema,
    fromThread: z.literal(true).optional(),
  })
  .strict()
  .refine(
    ({ turn }) =>
      turn.kind !== "button" || !storefrontDialogProduct(turn.value),
    { message: "Order through the product button route" },
  );

export const storefrontDialogOrderSchema = dialogInput
  .extend({
    value: z.string().min(1).max(64),
    fromThread: z.literal(true).optional(),
    threadId: z.uuid().optional(),
  })
  .strict();

export type IStorefrontDialogInput = z.infer<typeof storefrontDialogSchema>;
export type IStorefrontOpenConsultationInput = z.infer<
  typeof storefrontOpenConsultationSchema
>;
export type IStorefrontOrderProductInput = z.infer<
  typeof storefrontOrderProductSchema
> & { productId: string };
export type IStorefrontOrderRecommendationInput = {
  messageId: string;
  productId: string;
};
export type IStorefrontDialogOrderInput = z.infer<
  typeof storefrontDialogOrderSchema
> &
  IStorefrontOrderRecommendationInput;

export interface IStorefrontResult {
  view?: ICustomerWorkView;
  conversation?: IStorefrontConversation;
}

const dialogKeyboard = z.object({
  inline_keyboard: z
    .array(
      z
        .array(
          storefrontOrderCallbackButton.extend({
            callback_data: z
              .string()
              .min(1)
              .max(64)
              .regex(/^(?:sf:|svc:order:)/),
          }),
        )
        .min(1)
        .max(8),
    )
    .min(1)
    .max(16),
});

export function readStorefrontDialogButtons(message: IStorefrontOrderMessage) {
  if (
    message.variant !== "customer-work" ||
    message.metadata?.storefrontDialog !== true ||
    !message.workReplyKey?.startsWith("storefront-dialog:")
  ) {
    return undefined;
  }
  return dialogKeyboard.safeParse(message.interaction).data?.inline_keyboard;
}

export function readStorefrontOrderCallback(value: string) {
  if (!value.startsWith(storefrontOrderCallbackPrefix)) {
    return;
  }
  return z
    .uuid()
    .safeParse(value.slice(storefrontOrderCallbackPrefix.length))
    .data?.toLowerCase();
}

export function readStorefrontOrderButtons(
  message: IStorefrontOrderMessage,
): IStorefrontOrderButton[][] | undefined {
  if (
    message.variant !== "customer-work" ||
    !z.uuid().safeParse(executionReplyReference(message.workReplyKey))
      .success ||
    message.metadata?.[storefrontOrderButtonsMetadataKey] !== true
  ) {
    return;
  }
  const keyboard = storefrontOrderKeyboard.safeParse(message.interaction).data;
  if (!keyboard) {
    return;
  }
  const seen = new Set<string>();
  const rows: IStorefrontOrderButton[][] = [];
  for (const [button] of keyboard.inline_keyboard) {
    const productId = readStorefrontOrderCallback(button.callback_data);
    if (!productId || seen.has(productId)) {
      return;
    }
    seen.add(productId);
    rows.push([{ ...button, productId }]);
  }
  return rows;
}

export function storefrontOrderInteraction(
  services: Pick<
    IStorefrontProduct,
    "productId" | "slug" | "title" | "order"
  >[],
  language: "ru" | "en",
) {
  const prefix = language === "ru" ? "Заказать" : "Order";
  const seen = new Set<string>();
  const rows: { text: string; callback_data: string }[][] = [];
  for (const service of services) {
    const { productId, slug, title, order } = service;
    if (
      !order ||
      seen.has(productId) ||
      !z.uuid().safeParse(productId).success
    ) {
      continue;
    }
    seen.add(productId);
    rows.push([
      {
        text: `${prefix} · ${getLocalizedText(title, language, slug)}`,
        callback_data: `${storefrontOrderCallbackPrefix}${productId}`,
      },
    ]);
    if (rows.length === storefrontOrderButtonLimit) {
      break;
    }
  }
  return rows.length ? { inline_keyboard: rows } : undefined;
}
