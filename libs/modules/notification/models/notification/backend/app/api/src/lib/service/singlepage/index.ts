import { createModule } from "../module";
import { createModules } from "@sps/notification/backend/app/api/src/lib/modules";
import { Service as Delivery } from "../startup/delivery";
import {
  isConfirmedDeliveryRejection,
  type IDeliveryProgress,
} from "./delivery";
import { Repository } from "../../repository";
import "reflect-metadata";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/notification/backend/repository/database";
import { AWS, TelegramBot } from "@sps/shared-third-parties";
import {
  AWS_SES_FROM_EMAIL,
  NOTIFICATION_MODULE_NOTIFICATION_EXPIRATION_TIMEOUT,
  RBAC_SECRET_KEY,
  TELEGRAM_SERVICE_BOT_TOKEN,
} from "@sps/shared-utils";
import { api as notificationsToTemplatesApi } from "@sps/notification/relations/notifications-to-templates/sdk/server";
import { api as templateApi } from "@sps/notification/models/template/sdk/server";
import {
  type IModel as ITemplate,
  type IVerificationCode,
  verificationCodeSchema,
} from "@sps/notification/models/template/sdk/model";
import { InputFile } from "grammy";
import { InlineKeyboardButton } from "@grammyjs/types";
import {
  telegramMarkdownFormatter,
  logger,
  getNotificationTemplateChannel,
} from "@sps/backend-utils";
import {
  type IModel,
  telegramNotificationReplyIdsKey,
} from "@sps/notification/models/notification/sdk/model";

type INotificationAttachment = NonNullable<IModel["attachments"]>[number];

interface IVerificationCodeEmail {
  email: string;
  code: string;
  purpose?: IVerificationCode["purpose"];
  language?: string;
  expiresInMinutes?: number;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  declare repository: Repository;

  // Only the server can authorize a private file for this particular recipient and delivery.
  telegramDocument(
    notificationId: string,
    receiver: string,
    fileId: string,
  ): INotificationAttachment {
    if (!RBAC_SECRET_KEY) {
      throw new Error(
        "Configuration error. Notification signing key is missing",
      );
    }
    const signature = createHmac("sha256", RBAC_SECRET_KEY)
      .update(
        JSON.stringify(["telegram-document", notificationId, receiver, fileId]),
      )
      .digest("hex");
    return { type: "telegram-document", url: `${fileId}.${signature}` };
  }

  async updateDelivery(props: {
    id: string;
    data: Parameters<Repository["updateFirstByField"]>[2];
  }) {
    const notification = await this.repository.updateFirstByField(
      "id",
      props.id,
      props.data,
    );
    return notification;
  }

  withDeliveryLock<T>(id: string, operation: () => Promise<T>) {
    return this.repository.withDeliveryLock(id, operation);
  }

  async createDelivery(data: Parameters<Repository["createDelivery"]>[0]) {
    const notification = await this.repository.createDelivery(data);
    return notification;
  }

  async findTelegramReplyDelivery(input: {
    recipient: string;
    messageId: string;
  }) {
    const candidates = await this.repository.findTelegramDeliveryCandidates({
      ...input,
      status: "sent",
      limit: 2,
    });
    if (candidates.length === 1) {
      return candidates[0];
    }
    return undefined;
  }

  async sendVerificationCode(props: IVerificationCodeEmail) {
    if (!AWS_SES_FROM_EMAIL) {
      throw new Error("Configuration error. Email delivery is not configured.");
    }
    const payload = verificationCodeSchema.safeParse({
      code: props.code,
      purpose: props.purpose ?? "email-change",
      expiresInMinutes: props.expiresInMinutes ?? 10,
    });
    if (!payload.success) {
      throw new Error("Validation error. Invalid verification code");
    }
    const { subject, html } = await this.module.template.renderVerificationCode(
      {
        language: props.language,
        data: payload.data,
      },
    );
    const response = await new AWS().ses.sendEmail({
      to: props.email,
      from: AWS_SES_FROM_EMAIL,
      subject,
      html,
    });
    if (!response.MessageId) {
      throw new Error(
        "Internal error. The verification email could not be sent.",
      );
    }
    return { sent: true };
  }

  async sendPasswordReset(props: { email: string; code: string }) {
    if (!AWS_SES_FROM_EMAIL) {
      throw new Error("Configuration error. Email delivery is not configured.");
    }
    const templates = await this.module.template.find({
      params: {
        limit: 2,
        filters: {
          and: [{ column: "variant", method: "eq", value: "reset-password" }],
        },
      },
    });
    if (templates.length !== 1) {
      throw new Error(
        "Configuration error. Configure one reset-password email template.",
      );
    }

    const template = templates[0];
    const html = await this.module.template.render({
      id: template.id,
      type: "email",
      payload: { code: props.code },
    });
    if (!html) {
      throw new Error(
        "Internal error. Could not render the password reset email.",
      );
    }
    const response = await new AWS().ses.sendEmail({
      to: props.email,
      from: AWS_SES_FROM_EMAIL,
      subject: template.title || "Reset your password",
      html,
    });
    if (!response.MessageId) {
      throw new Error(
        "Internal error. The password reset email could not be sent.",
      );
    }
  }

  protected splitTelegramText(text: string, limit: number): string[] {
    if (!text) {
      return [""];
    }

    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > limit) {
      const slice = remaining.slice(0, limit);
      let splitIndex = Math.max(
        slice.lastIndexOf("\n"),
        slice.lastIndexOf(" "),
      );

      if (splitIndex <= 0) {
        splitIndex = limit;
      }

      chunks.push(remaining.slice(0, splitIndex));
      remaining = remaining.slice(splitIndex).trimStart();
    }

    if (remaining.length) {
      chunks.push(remaining);
    }

    return chunks;
  }

  protected normalizeTelegramProps(props: unknown[]) {
    if (!props.length) {
      return props;
    }

    const [text, options, ...rest] = props;

    if (typeof text === "string") {
      const parseMode =
        options && typeof options === "object"
          ? (options as Record<string, unknown>)?.parse_mode
          : undefined;
      const shouldFormat = !parseMode || parseMode === "MarkdownV2";
      const formattedText = shouldFormat
        ? telegramMarkdownFormatter({ input: text })
        : text;
      const nextOptions =
        options && typeof options === "object"
          ? {
              ...(options as Record<string, unknown>),
              parse_mode: parseMode || "MarkdownV2",
            }
          : { parse_mode: "MarkdownV2" };

      return [formattedText, nextOptions, ...rest];
    }

    return props;
  }

  protected normalizeInlineKeyboard(interaction?: {
    inline_keyboard?: {
      text: string;
      url?: string;
      callback_data?: string;
      copy_text?: {
        text: string;
      };
    }[][];
  }): InlineKeyboardButton[][] | undefined {
    if (!interaction?.inline_keyboard?.length) {
      return;
    }

    const keyboard = interaction.inline_keyboard
      .map((row) => {
        return row
          .map((button) => {
            if (button.url) {
              return {
                text: button.text,
                url: button.url,
              };
            }

            if (button.callback_data) {
              return {
                text: button.text,
                callback_data: button.callback_data,
              };
            }

            if (button.copy_text) {
              return {
                text: button.text,
                copy_text: {
                  text: button.copy_text.text,
                },
              };
            }

            return null;
          })
          .filter(Boolean) as InlineKeyboardButton[];
      })
      .filter((row) => row.length);

    return keyboard.length ? keyboard : undefined;
  }

  protected normalizeReplyMarkup(
    replyMarkup?:
      | {
          inline_keyboard?: {
            text: string;
            url?: string;
            callback_data?: string;
            copy_text?: {
              text: string;
            };
          }[][];
        }
      | Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    if (!replyMarkup || typeof replyMarkup !== "object") {
      return undefined;
    }

    const inlineKeyboard = this.normalizeInlineKeyboard(
      replyMarkup as {
        inline_keyboard?: {
          text: string;
          url?: string;
          callback_data?: string;
          copy_text?: {
            text: string;
          };
        }[][];
      },
    );
    const nextReplyMarkup = { ...(replyMarkup as Record<string, unknown>) };

    if (inlineKeyboard) {
      return { ...nextReplyMarkup, inline_keyboard: inlineKeyboard };
    }

    delete (nextReplyMarkup as { inline_keyboard?: unknown }).inline_keyboard;

    return Object.keys(nextReplyMarkup).length ? nextReplyMarkup : undefined;
  }

  async telegramEditMessage(props: {
    chatId: string | number;
    messageId: string | number;
    text: string;
    interaction?: {
      inline_keyboard?: {
        text: string;
        url?: string;
        callback_data?: string;
      }[][];
    };
    parseMode?: "MarkdownV2" | "HTML";
  }) {
    if (!TELEGRAM_SERVICE_BOT_TOKEN) {
      throw new Error(
        "Configuration error. TELEGRAM_SERVICE_BOT_TOKEN not set",
      );
    }

    const parseMode = props.parseMode || "MarkdownV2";
    const shouldFormat = parseMode === "MarkdownV2";
    const formattedText = shouldFormat
      ? telegramMarkdownFormatter({ input: props.text })
      : props.text;
    const inlineKeyboard = this.normalizeInlineKeyboard(props.interaction);

    const bot = new TelegramBot(TELEGRAM_SERVICE_BOT_TOKEN);

    try {
      const normalizedMessageId =
        typeof props.messageId === "string"
          ? parseInt(props.messageId, 10)
          : props.messageId;

      const options = {
        parse_mode: parseMode,
        ...(inlineKeyboard
          ? { reply_markup: { inline_keyboard: inlineKeyboard } }
          : {}),
      };

      try {
        await bot.api.editMessageText(
          props.chatId,
          normalizedMessageId,
          formattedText,
          options,
        );
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !error.message.includes("there is no text in the message to edit")
        ) {
          throw error;
        }

        await bot.api.editMessageCaption(props.chatId, normalizedMessageId, {
          caption: formattedText,
          ...options,
        });
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("message is not modified")
      ) {
        return;
      }

      throw error;
    }
  }

  async editBySourceSystem(props: {
    reciever: string;
    sourceSystemId: string | number;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. Secret key not found");
    }

    const notification = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "reciever",
              method: "eq",
              value: props.reciever,
            },
            {
              column: "sourceSystemId",
              method: "eq",
              value: String(props.sourceSystemId),
            },
          ],
        },
      },
    });

    if (!notification?.length) {
      throw new Error("Not Found error. Notification not found");
    }

    const entity = notification[0];

    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. 'RBAC_SECRET_KEY' not set.");
    }

    const notificationToTemplates = await notificationsToTemplatesApi.find({
      params: {
        filters: {
          and: [
            {
              column: "notificationId",
              method: "eq",
              value: entity.id,
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!notificationToTemplates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    const templates = await templateApi.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: notificationToTemplates.map(
                (notificationToTemplate) => notificationToTemplate.templateId,
              ),
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    if (!templates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    const method = getNotificationTemplateChannel(templates[0].variant);

    if (method !== "telegram") {
      return entity;
    }

    const template = templates.find(
      (item) => getNotificationTemplateChannel(item.variant) === "telegram",
    );

    if (!template) {
      throw new Error("Not Found error. Telegram template not found");
    }

    const renderResult = await templateApi.render({
      id: template.id,
      data: entity.data,
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    if (!renderResult) {
      throw new Error("Internal error. Template not rendered");
    }

    const parsedRenderResult = JSON.parse(renderResult);
    const text = parsedRenderResult.props?.[0] || "";
    const options = parsedRenderResult.props?.[1] || {};
    const parseMode = options?.parse_mode;
    const interaction = options?.reply_markup as {
      inline_keyboard?: {
        text: string;
        url?: string;
        callback_data?: string;
      }[][];
    };

    await this.telegramEditMessage({
      chatId: entity.reciever,
      messageId: entity.sourceSystemId || String(props.sourceSystemId),
      text,
      interaction,
      parseMode,
    });

    return entity;
  }

  async deleteBySourceSystem(props: {
    entity: IModel;
    reciever: string;
    sourceSystemId: string | number;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. 'RBAC_SECRET_KEY' not set.");
    }

    const notificationToTemplates = await notificationsToTemplatesApi.find({
      params: {
        filters: {
          and: [
            {
              column: "notificationId",
              method: "eq",
              value: props.entity.id,
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!notificationToTemplates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    const templates = await templateApi.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: notificationToTemplates.map(
                (notificationToTemplate) => notificationToTemplate.templateId,
              ),
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    if (!templates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    const method = getNotificationTemplateChannel(templates[0].variant);

    if (!TELEGRAM_SERVICE_BOT_TOKEN && method === "telegram") {
      throw new Error(
        "Configuration error. TELEGRAM_SERVICE_BOT_TOKEN not set",
      );
    }

    if (method !== "telegram") {
      return;
    }

    const bot = new TelegramBot(TELEGRAM_SERVICE_BOT_TOKEN as string);
    const normalizedMessageId =
      typeof props.sourceSystemId === "string"
        ? parseInt(props.sourceSystemId, 10)
        : props.sourceSystemId;

    try {
      await bot.api.deleteMessage(props.reciever, normalizedMessageId);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("message to delete not found")
      ) {
        return;
      }

      throw error;
    }
  }

  getMimeType(url: string) {
    const ext = url.split(".")?.pop()?.toLowerCase();

    const mimeTypes = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      mp4: "video/mp4",
      pdf: "application/pdf",
      txt: "text/plain",
    };

    if (!ext) {
      throw new Error("Validation error. Mime type not recognized");
    }

    return mimeTypes[ext] || "application/octet-stream";
  }

  protected isTelegramWebpageMediaFetchFailed(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);

    return (
      message.includes("WEBPAGE_CURL_FAILED") ||
      message.includes("WEBPAGE_MEDIA_EMPTY") ||
      message.includes("failed to get HTTP URL content") ||
      message.includes("wrong type of the web page content") ||
      message.includes("wrong file identifier/HTTP URL specified")
    );
  }

  protected isTelegramBlockedRecipientError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    const lowerMessage = message.toLowerCase();

    return (
      lowerMessage.includes("bot was blocked by the user") &&
      (lowerMessage.includes("403") ||
        lowerMessage.includes("forbidden") ||
        lowerMessage.includes("sendmessage"))
    );
  }

  protected isTelegramMissingThreadError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);

    return message.toLowerCase().includes("message thread not found");
  }

  protected async markAsError(params: { notification: IModel }) {
    const updatedNotification = await this.update({
      id: params.notification.id,
      data: {
        ...params.notification,
        status: "error",
      },
    });

    if (!updatedNotification) {
      throw new Error("Internal error. Notification not updated");
    }

    return updatedNotification;
  }

  protected getAttachmentFilename(attachment: INotificationAttachment) {
    try {
      const parsedUrl = new URL(attachment.url);
      const filename = parsedUrl.pathname.split("/").filter(Boolean).pop();

      if (filename) {
        return filename;
      }
    } catch {
      const filename = attachment.url.split("/").filter(Boolean).pop();

      if (filename) {
        return filename;
      }
    }

    return "attachment";
  }

  protected async createTelegramAttachmentInputFile(props: {
    attachment: INotificationAttachment;
  }) {
    let bytes: Uint8Array | undefined;

    try {
      const response = await fetch(props.attachment.url, {
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength) {
          bytes = new Uint8Array(arrayBuffer);
        }
      }
    } catch {
      bytes = undefined;
    }

    if (!bytes) {
      bytes = await this.readLocalPublicAttachmentBytes({
        attachment: props.attachment,
      });
    }

    if (!bytes?.byteLength) {
      throw new Error(
        `Telegram attachment upload fallback failed. Could not fetch ${props.attachment.url}`,
      );
    }

    return new InputFile(bytes, this.getAttachmentFilename(props.attachment));
  }

  protected async readLocalPublicAttachmentBytes(props: {
    attachment: INotificationAttachment;
  }) {
    let pathname: string;

    try {
      pathname = new URL(props.attachment.url).pathname;
    } catch {
      return;
    }

    if (!pathname.startsWith("/public/")) {
      return;
    }

    const relativePath = normalize(
      decodeURIComponent(pathname.replace(/^\/public\//, "")),
    );

    if (relativePath.startsWith("..")) {
      return;
    }

    const candidates = [
      join(process.cwd(), "public", relativePath),
      join(process.cwd(), "apps/api/public", relativePath),
    ];

    for (const candidate of candidates) {
      try {
        return await readFile(candidate);
      } catch {
        continue;
      }
    }

    return undefined;
  }

  protected async createTelegramMediaGroup(props: {
    attachments: INotificationAttachment[];
    formattedCaption: string;
    finalParseMode: string;
    uploadFiles?: boolean;
  }) {
    return Promise.all(
      props.attachments.map(async (attachment, index) => {
        const mimeType = this.getMimeType(attachment.url);
        let media;
        if (props.uploadFiles) {
          media = await this.createTelegramAttachmentInputFile({ attachment });
        } else {
          media = attachment.url;
        }

        return {
          type: mimeType.startsWith("image/") ? "photo" : "document",
          media,
          ...(index === 0 && {
            caption: props.formattedCaption,
            parse_mode: props.finalParseMode,
          }),
        };
      }),
    );
  }

  async provider(props: {
    method: "email" | "telegram";
    provider: "Amazon SES" | "Telegram";
    id: string;
    template: ITemplate;
    dropMessageThreadId?: boolean;
    timeoutMs?: number;
    singleMessage?: boolean;
    delivery?: IDeliveryProgress;
  }): Promise<IModel> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. Secret key not found");
    }

    const entity = await this.findById({
      id: props.id,
    });

    if (!entity) {
      throw new Error("Not Found error. Notification not found");
    }

    if (!entity.reciever) {
      throw new Error("Not Found error. Reciever not found");
    }

    const attachments = entity.attachments || [];

    const validAttachments: typeof attachments = [];
    const preparationSignal = AbortSignal.timeout(props.timeoutMs ?? 25000);

    const privateDocuments = new Map<string, InputFile>();
    const hasPublicAttachments = attachments.some(
      ({ type }) => type !== "telegram-document",
    );
    for (const attachment of attachments) {
      preparationSignal.throwIfAborted();
      if (attachment.type === "telegram-document") {
        const [fileId] = attachment.url.split(".");
        const expected = this.telegramDocument(
          entity.id,
          entity.reciever,
          fileId,
        );
        const signature = Buffer.from(attachment.url);
        const reference = Buffer.from(expected.url);
        if (
          props.method !== "telegram" ||
          hasPublicAttachments ||
          signature.length !== reference.length ||
          !timingSafeEqual(signature, reference)
        ) {
          throw new Error("Permission error. Invalid document delivery");
        }
        const file =
          await this.modules.fileStorage.file.privateContent.findById({
            id: fileId,
          });
        if (!file) {
          throw new Error(
            "Not Found error. The Telegram document is unavailable",
          );
        }
        privateDocuments.set(
          attachment.url,
          new InputFile(file.bytes, file.name),
        );
        validAttachments.push(attachment);
        continue;
      }
      try {
        const response = await fetch(attachment.url, {
          method: "HEAD",
          signal: AbortSignal.any([
            preparationSignal,
            AbortSignal.timeout(10000),
          ]),
        });
        if (response.ok) {
          validAttachments.push(attachment);
        }
      } catch (error) {
        console.log(`Error checking ${attachment.url}:`, error);
      }
    }

    preparationSignal.throwIfAborted();
    let sourceSystemId: string | undefined;
    const telegramReplyIds = new Set<string>();
    const rememberTelegramReplyId = (message: { message_id?: number }) => {
      if (message.message_id) {
        telegramReplyIds.add(String(message.message_id));
      }
    };

    if (props.method === "email") {
      if (props.provider === "Amazon SES") {
        if (!AWS_SES_FROM_EMAIL) {
          throw new Error("Configuration error. AWS SES from email not found");
        }

        const renderResult = await templateApi.render({
          id: props.template.id,
          data: entity.data,
          options: {
            redirect: "error",
            signal: AbortSignal.timeout(props.timeoutMs ?? 15000),
            headers: {
              "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            },
          },
        });

        if (!renderResult) {
          throw new Error("Internal error. Template not rendered");
        }

        await props.delivery?.verifyContent(
          JSON.stringify([
            entity.reciever,
            entity.title,
            props.template.title,
            renderResult,
            validAttachments,
          ]),
        );
        const aws = new AWS();

        const from = AWS_SES_FROM_EMAIL;
        const response = await aws.ses.sendEmail({
          to: entity.reciever,
          subject:
            entity.title ||
            props.template.title ||
            "Notification from Single Page Startup",
          html: renderResult,
          from,
          filePaths: validAttachments.map((attachment) => attachment.url),
          signal: AbortSignal.timeout(props.timeoutMs ?? 15000),
          ...(props.delivery && { deliver: props.delivery.email }),
        });
        if (response.MessageId) {
          sourceSystemId = String(response.MessageId);
        }
      }
    } else if (props.method === "telegram") {
      if (!props.template) {
        throw new Error("Not Found error. Template not found");
      }

      if (entity.reciever && TELEGRAM_SERVICE_BOT_TOKEN) {
        const renderResult = await templateApi.render({
          id: props.template.id,
          data: entity.data,
          options: {
            redirect: "error",
            signal: AbortSignal.timeout(props.timeoutMs ?? 15000),
            headers: {
              "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            },
          },
        });

        if (renderResult) {
          await props.delivery?.verifyContent(
            JSON.stringify([entity.reciever, renderResult, validAttachments]),
          );
          const parsedRenderResult = JSON.parse(renderResult);

          if (entity.data?.telegramTopicRequired === true) {
            const topic = entity.data.socialModule?.thread?.sourceSystemId;
            if (
              typeof topic !== "string" ||
              !/^[1-9]\d{0,15}$/.test(topic) ||
              String(parsedRenderResult.props?.[1]?.message_thread_id) !==
                topic ||
              props.dropMessageThreadId
            ) {
              throw new Error(
                "Permission error. Telegram topic binding is unavailable",
              );
            }
          }

          if (props.singleMessage) {
            const text = parsedRenderResult.props?.[0];
            if (
              validAttachments.length ||
              parsedRenderResult.method !== "sendMessage" ||
              typeof text !== "string" ||
              !text.trim() ||
              text.length > 4000
            ) {
              throw new Error(
                "Validation error. Bounded delivery requires one text message (1–4000 characters)",
              );
            }
          }

          if (props.dropMessageThreadId) {
            const renderedOptions = parsedRenderResult.props?.[1];

            if (renderedOptions && typeof renderedOptions === "object") {
              delete (renderedOptions as { message_thread_id?: unknown })
                .message_thread_id;
            }
          }

          const clientOptions = {
            client: { timeoutSeconds: (props.timeoutMs ?? 30000) / 1000 },
          };
          const bot = new TelegramBot(
            TELEGRAM_SERVICE_BOT_TOKEN,
            clientOptions,
          );
          if (props.delivery) {
            bot.api.config.use(props.delivery.telegram);
          }

          if (validAttachments?.length) {
            const captionOptions = parsedRenderResult.props[1] || {};
            const baseCaptionOptions = { ...(captionOptions || {}) };
            delete (baseCaptionOptions as { reply_markup?: unknown })
              .reply_markup;
            const mediaGroupOptions = { ...baseCaptionOptions };
            delete (mediaGroupOptions as { parse_mode?: unknown }).parse_mode;
            const normalizedReplyMarkup = this.normalizeReplyMarkup(
              (captionOptions as { reply_markup?: unknown })?.reply_markup as {
                inline_keyboard?: {
                  text: string;
                  url?: string;
                  callback_data?: string;
                }[][];
              },
            );
            const parseMode = captionOptions?.parse_mode;
            const shouldFormat = !parseMode || parseMode === "MarkdownV2";
            const captionSource = parsedRenderResult.props[0] || "";
            const captionLimit = 1024;
            const captionChunks = this.splitTelegramText(
              captionSource,
              captionLimit,
            );
            const formattedCaption = shouldFormat
              ? telegramMarkdownFormatter({
                  input: captionChunks.shift() || "",
                })
              : captionChunks.shift() || "";
            const finalParseMode = parseMode || "MarkdownV2";
            let replyMarkupDelivered = false;

            if (privateDocuments.size) {
              for (const [index, document] of [
                ...privateDocuments.values(),
              ].entries()) {
                const isFirst = index === 0;
                const isLast = index === privateDocuments.size - 1;
                const includeReplyMarkup =
                  isLast && !captionChunks.length && normalizedReplyMarkup;
                const response = await bot.api.sendDocument(
                  entity.reciever,
                  document,
                  {
                    ...baseCaptionOptions,
                    ...(isFirst && formattedCaption
                      ? {
                          caption: formattedCaption,
                          parse_mode: finalParseMode,
                        }
                      : {}),
                    ...(includeReplyMarkup
                      ? { reply_markup: normalizedReplyMarkup }
                      : {}),
                  },
                );
                rememberTelegramReplyId(response);
                if (!sourceSystemId || includeReplyMarkup) {
                  sourceSystemId = String(response.message_id);
                }
                replyMarkupDelivered = Boolean(includeReplyMarkup);
              }
            } else if (validAttachments.length === 1) {
              const attachment = validAttachments[0];
              const mimeType = this.getMimeType(attachment.url);
              const sendAttachment = async (uploadFile: boolean) => {
                const media = uploadFile
                  ? await this.createTelegramAttachmentInputFile({ attachment })
                  : attachment.url;
                const includeReplyMarkup =
                  !captionChunks.length && normalizedReplyMarkup;
                const options = {
                  ...baseCaptionOptions,
                  ...(formattedCaption
                    ? {
                        caption: formattedCaption,
                        parse_mode: finalParseMode,
                      }
                    : {}),
                  ...(includeReplyMarkup
                    ? { reply_markup: normalizedReplyMarkup }
                    : {}),
                };

                if (mimeType.startsWith("image/")) {
                  return bot.api.sendPhoto(
                    entity.reciever,
                    media as any,
                    options as any,
                  );
                }

                return bot.api.sendDocument(
                  entity.reciever,
                  media as any,
                  options as any,
                );
              };
              let response;

              try {
                response = await sendAttachment(false);
              } catch (error) {
                if (
                  (props.delivery && !isConfirmedDeliveryRejection(error)) ||
                  !this.isTelegramWebpageMediaFetchFailed(error)
                ) {
                  throw error;
                }

                response = await sendAttachment(true);
              }

              rememberTelegramReplyId(response);
              sourceSystemId = String(response.message_id);
              replyMarkupDelivered = Boolean(
                !captionChunks.length && normalizedReplyMarkup,
              );
            } else {
              const mediaGroup = await this.createTelegramMediaGroup({
                attachments: validAttachments,
                formattedCaption,
                finalParseMode,
              });
              let response;

              try {
                response = await bot.api.sendMediaGroup(
                  entity.reciever,
                  mediaGroup as any,
                  Object.keys(mediaGroupOptions).length
                    ? (mediaGroupOptions as any)
                    : undefined,
                );
              } catch (error) {
                if (
                  (props.delivery && !isConfirmedDeliveryRejection(error)) ||
                  !this.isTelegramWebpageMediaFetchFailed(error)
                ) {
                  throw error;
                }

                const uploadMediaGroup = await this.createTelegramMediaGroup({
                  attachments: validAttachments,
                  formattedCaption,
                  finalParseMode,
                  uploadFiles: true,
                });

                response = await bot.api.sendMediaGroup(
                  entity.reciever,
                  uploadMediaGroup as any,
                  Object.keys(mediaGroupOptions).length
                    ? (mediaGroupOptions as any)
                    : undefined,
                );
              }

              for (const message of response) {
                rememberTelegramReplyId(message);
              }
              if (response.length) {
                const messageId = response[0].message_id;

                sourceSystemId = String(messageId);
              }
            }

            if (captionChunks.length) {
              const chunkCount = captionChunks.length;
              for (const [index, chunk] of captionChunks.entries()) {
                const isLast = index === chunkCount - 1;
                const nextOptions = {
                  ...baseCaptionOptions,
                  ...(isLast && normalizedReplyMarkup
                    ? { reply_markup: normalizedReplyMarkup }
                    : {}),
                };
                if (!isLast) {
                  delete (nextOptions as { reply_markup?: unknown })
                    .reply_markup;
                }
                const formattedChunk = shouldFormat
                  ? telegramMarkdownFormatter({ input: chunk })
                  : chunk;
                const response = await bot.api.sendMessage(
                  entity.reciever,
                  formattedChunk,
                  nextOptions,
                );
                rememberTelegramReplyId(response);
                if (isLast && normalizedReplyMarkup) {
                  sourceSystemId = String(response.message_id);
                }
              }
            } else if (normalizedReplyMarkup && !replyMarkupDelivered) {
              const response = await bot.api.sendMessage(entity.reciever, ".", {
                ...baseCaptionOptions,
                reply_markup: normalizedReplyMarkup,
              });
              rememberTelegramReplyId(response);
              sourceSystemId = String(response.message_id);
            }
          } else {
            const rawProps = parsedRenderResult.props || [];
            if (
              parsedRenderResult.method === "sendMessage" &&
              typeof rawProps[0] === "string"
            ) {
              const [text, options] = rawProps;
              const parseMode =
                options && typeof options === "object"
                  ? (options as Record<string, unknown>)?.parse_mode
                  : undefined;
              const shouldFormat = !parseMode || parseMode === "MarkdownV2";
              const baseOptions =
                options && typeof options === "object"
                  ? { ...(options as Record<string, unknown>) }
                  : undefined;
              if (baseOptions) {
                delete (baseOptions as { reply_markup?: unknown }).reply_markup;
                baseOptions.parse_mode = parseMode || "MarkdownV2";
              }
              const normalizedReplyMarkup = this.normalizeReplyMarkup(
                (options as { reply_markup?: unknown })?.reply_markup as {
                  inline_keyboard?: {
                    text: string;
                    url?: string;
                    callback_data?: string;
                    copyText?: {
                      text: string;
                    };
                  }[][];
                },
              );
              const chunks = this.splitTelegramText(text as string, 4000);
              const chunkCount = chunks.length;
              let lastResponse: { message_id?: number } | undefined = undefined;

              for (const [index, chunk] of chunks.entries()) {
                const isLast = index === chunkCount - 1;
                const nextOptions = baseOptions
                  ? {
                      ...baseOptions,
                      ...(isLast && normalizedReplyMarkup
                        ? { reply_markup: normalizedReplyMarkup }
                        : {}),
                    }
                  : normalizedReplyMarkup && isLast
                    ? { reply_markup: normalizedReplyMarkup }
                    : undefined;

                if (nextOptions && !isLast) {
                  delete (nextOptions as { reply_markup?: unknown })
                    .reply_markup;
                }

                const formattedChunk = shouldFormat
                  ? telegramMarkdownFormatter({ input: chunk })
                  : chunk;
                const response = await bot.api.sendMessage(
                  entity.reciever,
                  formattedChunk,
                  nextOptions as any,
                );
                rememberTelegramReplyId(response);
                lastResponse = response;
              }

              if (lastResponse?.message_id) {
                sourceSystemId = String(lastResponse.message_id);
              }
            } else {
              const formattedProps = this.normalizeTelegramProps(rawProps);
              const response = await bot.api[parsedRenderResult.method](
                entity.reciever,
                ...formattedProps,
              );

              rememberTelegramReplyId(response);
              if (response.message_id) {
                sourceSystemId = String(response.message_id);
              }
            }
          }
        }
      }
    }

    if (!sourceSystemId) {
      throw new Error(
        "Internal error. Notification was not accepted by the delivery provider",
      );
    }

    const updatedNotification = await this.update({
      id: entity.id,
      data: {
        ...entity,
        data: telegramReplyIds.size
          ? {
              ...entity.data,
              [telegramNotificationReplyIdsKey]: [...telegramReplyIds],
            }
          : entity.data,
        sourceSystemId,
        status: "sent",
      },
    });

    if (!updatedNotification) {
      throw new Error("Internal error. Notification not updated");
    }

    return updatedNotification;
  }

  protected isExpired(notification: IModel): boolean {
    const createdAtTimestamp = new Date(notification.createdAt).getTime();

    if (Number.isNaN(createdAtTimestamp)) {
      return false;
    }

    return (
      createdAtTimestamp <
      Date.now() - NOTIFICATION_MODULE_NOTIFICATION_EXPIRATION_TIMEOUT
    );
  }

  protected async deleteBestEffort(params: { id: string }) {
    try {
      await this.delete({ id: params.id });
    } catch {
      return;
    }
  }

  async send(params: { id: string }): Promise<IModel | null> {
    const notification = await this.findById(params);
    if (
      !notification ||
      notification.status !== "new" ||
      notification.variant === "in-app"
    ) {
      return notification;
    }
    if (this.isExpired(notification)) {
      await this.deleteBestEffort(params);
      return null;
    }
    if (new Date(notification.sendAfter ?? 0).getTime() > Date.now()) {
      return notification;
    }
    return new Delivery(this, this.modules.broadcast.channel).execute(
      params.id,
    );
  }

  async enqueueDelivery(id: string, requestDigest?: string) {
    const delivery = new Delivery(this, this.modules.broadcast.channel);
    await delivery.enqueue(id, requestDigest);
  }

  async sendPending() {
    const deadline = Date.now() + 25000;
    const notifications = await this.find({
      params: {
        limit: 100,
        orderBy: { and: [{ column: "sendAfter", method: "asc" }] },
        filters: {
          and: [
            { column: "status", method: "eq", value: "new" },
            { column: "variant", method: "ne", value: "in-app" },
            {
              column: "sendAfter",
              method: "lte",
              value: new Date().toISOString(),
            },
          ],
        },
      },
    });
    for (const notification of notifications) {
      if (Date.now() >= deadline) {
        break;
      }
      // Security summaries retain their own coalescing/fallback schedule.
      if (notification.variant.startsWith("bounded-")) {
        continue;
      }
      try {
        await this.send({ id: notification.id });
      } catch {
        logger.warn({
          event: "notification.delivery.dispatch-failed",
          notificationId: notification.id,
        });
      }
    }
    await this.deleteExpired();
    await new Delivery(this, this.modules.broadcast.channel).cleanup();
  }

  async sendNow(
    params: { id: string },
    delivery?: IDeliveryProgress,
  ): Promise<IModel | null> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. Secret key not found");
    }

    const notification = await this.findById({
      id: params.id,
    });

    if (!notification || notification.variant === "in-app") {
      return null;
    }

    if (this.isExpired(notification)) {
      await this.deleteBestEffort({ id: notification.id });
      return null;
    }

    if (notification.status !== "new") {
      return notification;
    }

    const sendAfterTimestamp = new Date(
      notification.sendAfter ?? new Date(),
    ).getTime();

    const currentTimestamp = new Date().getTime();

    if (sendAfterTimestamp > currentTimestamp) {
      return notification;
    }

    const notificationToTemplates = await notificationsToTemplatesApi.find({
      params: {
        filters: {
          and: [
            {
              column: "notificationId",
              method: "eq",
              value: params.id,
            },
          ],
        },
      },
      options: {
        signal: AbortSignal.timeout(10000),
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!notificationToTemplates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    const templates = await templateApi.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: notificationToTemplates.map(
                (notificationToTemplate) => notificationToTemplate.templateId,
              ),
            },
          ],
        },
      },
      options: {
        signal: AbortSignal.timeout(10000),
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    if (!templates?.length) {
      throw new Error("Not Found error. Template not found");
    }

    for (const template of templates) {
      const type = getNotificationTemplateChannel(template.variant);

      if (!type) {
        throw new Error(
          "Validation error. Invalid type. Expected 'email|telegram'. Got: " +
            type,
        );
      }

      if (type === "email") {
        return await this.provider({
          method: "email",
          provider: "Amazon SES",
          id: params.id,
          template,
          delivery,
        });
      } else if (type === "telegram") {
        try {
          return await this.provider({
            method: "telegram",
            provider: "Telegram",
            id: params.id,
            template,
            delivery,
          });
        } catch (error) {
          if (delivery && !isConfirmedDeliveryRejection(error)) {
            throw error;
          }
          if (this.isTelegramBlockedRecipientError(error)) {
            return await this.markAsError({ notification });
          }

          if (this.isTelegramMissingThreadError(error)) {
            if (notification.data?.telegramTopicRequired === true) {
              throw error;
            }
            return await this.provider({
              method: "telegram",
              provider: "Telegram",
              id: params.id,
              template,
              delivery,
              dropMessageThreadId: true,
            });
          }

          throw error;
        }
      }
    }

    return notification;
  }

  async deleteExpired() {
    const expiredNotifications = await this.repository.expiredDeliveryIds(
      new Date(
        Date.now() - NOTIFICATION_MODULE_NOTIFICATION_EXPIRATION_TIMEOUT,
      ),
    );

    await Promise.allSettled(
      expiredNotifications.map((notification) =>
        this.delete({ id: notification.id }).catch((error) => {
          //
        }),
      ),
    );
  }
}
