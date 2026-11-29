import { z } from "zod";
import { getLocalizedText } from "@sps/shared-utils/localized-text";
import type { ICustomerWorkView } from "./customer-work";

export const frameworkAgentServicesStoreSlug = "framework-agent-services";
export const agentServicesCatalogPath = "/agent-services/catalog";
export const agentServicesConsultationPrefix = "agent-services-consultation:";
export const storefrontOrderCallbackPrefix = "svc:order:";
export const storefrontDialogCallbackPrefix = "sf:";
export const storefrontOrderButtonsMetadataKey = "storefrontOrderButtons";

export const storefrontChatCommands = [
  {
    command: "exit",
    ru: "Вернуться к консультанту",
    en: "Return to the consultant",
  },
  { command: "catalog", ru: "Посмотреть услуги", en: "Browse services" },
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
    /^(?:каталог(?: услуг)?|(?:покажи(?:те)? |открой(?:те)? )(?:мне )?(?:каталог(?: услуг)?|услуги)|какие (?:у вас (?:есть )?услуги|услуги у вас есть|есть услуги)|catalog(?:ue)?|services|show (?:me )?(?:the )?(?:service )?(?:catalog(?:ue)?|services)|what services do you (?:have|offer))$/u.test(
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

export type TAgentServicesChannel = "web" | "telegram";
export type TAgentServicesTitle = Record<string, string | undefined>;

export interface IAgentServicesCategory {
  id: string;
  slug: string;
  title: TAgentServicesTitle;
}

export interface IAgentServicesService {
  productId: string;
  offerId: string;
  slug: string;
  title: TAgentServicesTitle;
  description?: TAgentServicesTitle;
  pricingLabel?: TAgentServicesTitle;
  categoryIds: string[];
  consultation: boolean;
  order: boolean;
}

export interface IAgentServicesCatalog {
  storeId: string;
  categories: IAgentServicesCategory[];
  services: IAgentServicesService[];
  consultation: boolean;
}

export interface IAgentServicesConversation {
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

export interface IAgentServicesConversations {
  items: IAgentServicesConversation[];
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

export const agentServicesCommandSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("dialog"),
      turn: storefrontDialogTurnSchema,
      fromThread: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("open-consultation"),
      productId: z.uuid().optional(),
      operationKey: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("order-service"),
      productId: z.uuid(),
      operationKey: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("order-recommendation"),
      messageId: z.uuid(),
      productId: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("resume"),
      taskId: z.uuid(),
    })
    .strict(),
  z.object({ operation: z.literal("exit") }).strict(),
]);
export type TAgentServicesCommand = z.infer<typeof agentServicesCommandSchema>;

export interface IAgentServicesResult {
  view?: ICustomerWorkView;
  conversation?: IAgentServicesConversation;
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
    !message.workReplyKey?.startsWith("attempt:") ||
    !z.uuid().safeParse(message.workReplyKey.slice("attempt:".length))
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
  services: IAgentServicesService[],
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
