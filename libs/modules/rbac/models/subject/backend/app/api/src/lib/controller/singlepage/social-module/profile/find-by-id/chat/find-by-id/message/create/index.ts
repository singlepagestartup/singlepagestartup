import { TelegramMessageDelivery } from "../../../../../../../../../service/startup/telegram/message-delivery";
import { getAudioTranscriptionMetadata } from "../../../../../../../../../service/singlepage/social-module/chat/audio-transcription";
import { Service as AudioTranscriptionService } from "../../../../../../../../../service/startup/social-module/chat/audio-transcription";
import { Service as ChatAttachments } from "../../../../../../../../../service/startup/social-module/chat/attachments";
import { Service as History } from "../../../../../../../../../service/startup/social-module/chat/history";
import { Service as MessageCreate } from "../../../../../../../../../service/startup/social-module/chat/message-create";
import { Service as ChatMessages } from "../../../../../../../../../service/startup/social-module/chat/messages";
import {
  PRIVATE_RESPONSE_CONTEXT_KEY,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
  assertSupportedChatAttachments,
} from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../service";
import { Service as Membership } from "../../../../../../../../../service/startup/social-module/chat/membership";
import {
  authorization,
  assertKnowledgeAttachmentBytes,
  getHttpErrorType,
  currentRequestDiagnostics,
} from "@sps/backend-utils";
import {
  IModel as ISocialModuleMessage,
  shouldAwaitSocialMessageNotification,
} from "@sps/social/models/message/sdk/model";
import { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import {
  CRM_WORKSPACE_STAFF_MESSAGE_PREFIX,
  normalizeRbacAiReactionRequestMetadata,
  attachedProductReferenceSchema,
  type IAttachedProductReference,
} from "@sps/rbac/models/subject/sdk/model";
import { isStoreEmployeeTraining } from "@sps/crm/models/task/sdk/model";
import {
  PROVIDER_MODEL_SELECTION_METADATA_KEY,
  providerModelSelection,
  type IProviderModelSelection,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { projectCustomerWorkAttachments } from "../../../../../../../../../service/singlepage/ecommerce/customer-work/media";
import { resolveTelegramCustomerWorkReply } from "../../../../../../../../../service/singlepage/telegram/customer-work-reply";

export class Handler {
  service: Service;
  audioTranscriptionService: AudioTranscriptionService;

  constructor(service: Service) {
    this.service = service;
    this.audioTranscriptionService = new AudioTranscriptionService(service);
  }

  async execute(c: Context, next: any): Promise<Response> {
    const diagnostics = currentRequestDiagnostics();
    const operation = {
      stage: "chat.access",
      attachmentCount: 0,
      attachmentBytes: 0,
      attachmentTypes: [] as string[],
    };
    if (diagnostics) {
      diagnostics.operation = operation;
    }
    try {
      if (!RBAC_JWT_SECRET) {
        throw new Error("Configuration error. RBAC_JWT_SECRET not set");
      }

      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC_SECRET_KEY not set");
      }

      const id = c.req.param("id");

      if (!id) {
        throw new Error("Validation error. No id provided");
      }

      const socialModuleProfileId = c.req.param("socialModuleProfileId");

      if (!socialModuleProfileId) {
        throw new Error("Validation error. No socialModuleProfileId provided");
      }

      const socialModuleChatId = c.req.param("socialModuleChatId");

      if (!socialModuleChatId) {
        throw new Error("Validation error. No socialModuleChatId provided");
      }

      const socialModuleThreadIdFromPath = c.req.param("socialModuleThreadId");

      await new Membership(this.service).assertProfileCanAccessChat({
        subjectId: id,
        profileId: socialModuleProfileId,
        chatId: socialModuleChatId,
      });

      operation.stage = "message.parse";
      const formData = await c.req.formData();
      const files = formData
        .getAll("files")
        .filter((item): item is File => item instanceof File);
      operation.attachmentCount = files.length;
      operation.attachmentBytes = files.reduce(
        (size, file) => size + file.size,
        0,
      );
      for (const file of files.slice(0, 8)) {
        // MIME values come from the client. Store only a fixed family.
        const family = file.type.split("/", 1)[0];
        operation.attachmentTypes.push(
          ["audio", "video", "image", "text", "application"].includes(family)
            ? family
            : "other",
        );
      }
      const dataField = formData.get("data");

      if (typeof dataField !== "string") {
        throw new Error(
          "Invalid body. Expected body['data'] with type of JSON.stringify(...). Got: " +
            typeof dataField,
        );
      }

      const parsedBody: {
        data?: {
          [key: string]: any;
        };
      } = {};

      try {
        parsedBody.data = JSON.parse(dataField);
      } catch {
        throw new Error("Validation error. Invalid JSON in body['data']");
      }

      if (parsedBody.data) {
        const {
          description,
          title,
          subtitle,
          metadata,
          sourceSystemId,
          threadId,
          telegramReplyToMessageId,
        } = parsedBody.data;
        parsedBody.data = {
          description,
          title,
          subtitle,
          metadata,
          sourceSystemId,
          threadId,
          ...(telegramReplyToMessageId !== undefined && {
            telegramReplyToMessageId,
          }),
        };
      }
      let requestMetadata: Record<string, unknown> | undefined;
      let attachedProduct: IAttachedProductReference | undefined;
      let providerSelection: IProviderModelSelection | undefined;
      if (parsedBody.data?.metadata !== undefined) {
        const metadata = normalizeRbacAiReactionRequestMetadata(
          parsedBody.data.metadata,
        );
        if (metadata) {
          if ("productCardReference" in metadata) {
            throw new Error(
              "Validation error. Product cards are created by the store",
            );
          }
          if ("attachedProduct" in metadata) {
            const reference = attachedProductReferenceSchema.safeParse(
              metadata.attachedProduct,
            );
            if (!reference.success) {
              throw new Error("Validation error. Invalid product attachment");
            }
            attachedProduct = reference.data;
            delete metadata.attachedProduct;
          }
          if (PROVIDER_MODEL_SELECTION_METADATA_KEY in metadata) {
            const provider = providerModelSelection.safeParse(
              metadata[PROVIDER_MODEL_SELECTION_METADATA_KEY],
            );
            if (!provider.success) {
              throw new Error(
                "Validation error. Invalid provider model selection",
              );
            }
            metadata[PROVIDER_MODEL_SELECTION_METADATA_KEY] = provider.data;
            providerSelection = provider.data;
          }
          parsedBody.data.metadata = metadata;
          requestMetadata = metadata;
        }
      }

      const requestedThreadId =
        typeof parsedBody.data?.threadId === "string"
          ? parsedBody.data.threadId.trim()
          : "";
      operation.stage = "thread.resolve";
      const socialModuleThreadId = await this.resolveTargetThreadId({
        socialModuleChatId,
        pathSocialModuleThreadId: socialModuleThreadIdFromPath || undefined,
        requestedThreadId: requestedThreadId || undefined,
      });

      const incomingId = parsedBody.data?.sourceSystemId;
      const sourceSystemId =
        typeof incomingId === "string" ? incomingId.trim() : "";
      if (sourceSystemId.startsWith(CRM_WORKSPACE_STAFF_MESSAGE_PREFIX)) {
        throw new Error("Validation error. This message key is reserved");
      }
      if (c.get("isOrderSupport") && attachedProduct) {
        throw new Error(
          "Validation error. A product question requires a consultation",
        );
      }
      if (c.get("isOrderSupport")) {
        operation.stage = "order-support.message";
        const message = await this.service.customerWork.orderSupport.send({
          customerId: id,
          chatId: socialModuleChatId,
          threadId: socialModuleThreadId,
          profileId: socialModuleProfileId,
          text: parsedBody.data?.description,
          sourceSystemId: sourceSystemId || undefined,
          attachments: files,
        });
        if (!message) {
          throw new Error("Not Found error. Order support is unavailable");
        }
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        return c.json({
          data: {
            ...projectCustomerWorkAttachments(message),
            authorProfileIds: [socialModuleProfileId],
            attachments: [],
          },
        });
      }
      const chat = await this.service.modules.social.chat.findById({
        id: socialModuleChatId,
      });
      if (chat?.variant === "store-employee") {
        if (attachedProduct) {
          throw new Error(
            "Validation error. A product question requires a consultation",
          );
        }
        operation.stage = "employee-training.message";
        const message = await this.service.customerWork.sendEmployeeTraining({
          actorId: id,
          senderAccessToken: authorization(c),
          actorProfileId: socialModuleProfileId,
          chat,
          threadId: socialModuleThreadId,
          text: parsedBody.data?.description,
          sourceSystemId: sourceSystemId || undefined,
          selection: providerSelection,
          attachments: files,
        });
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        return c.json({
          data: {
            ...projectCustomerWorkAttachments(message),
            authorProfileIds: [socialModuleProfileId],
            attachments: [],
          },
        });
      }
      if (isStoreEmployeeTraining(sourceSystemId)) {
        throw new Error("Validation error. This message key is reserved");
      }
      const attachmentScope = {
        subjectId: id,
        profileId: socialModuleProfileId,
        chatId: socialModuleChatId,
        threadId: socialModuleThreadId,
      };
      if (chat?.variant === "order-support") {
        c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
        const result = await this.service.placedOrderSupport.send({
          ...attachmentScope,
          text: parsedBody.data?.description,
          sourceSystemId,
          files,
          hasUnsupportedOptions: Boolean(attachedProduct || providerSelection),
        });
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        if (!result.privateAttachments) {
          return this.existingMessageResponse(
            c,
            result.message,
            attachmentScope,
            chat.variant,
          );
        }
        return c.json({
          data: {
            ...result.message,
            authorProfileIds: [socialModuleProfileId],
            attachments: [],
            privateAttachments: result.privateAttachments,
          },
        });
      }
      const messageCreate = new MessageCreate(this.service);
      let fingerprint: string | undefined;
      if (sourceSystemId && chat?.variant === "telegram") {
        fingerprint = await messageCreate.telegramFingerprint(
          parsedBody.data ?? {},
          files,
        );
      }
      if (sourceSystemId) {
        const existingMessage = await this.findExistingBySourceSystemId({
          sourceSystemId,
          socialModuleChatId,
          socialModuleThreadId,
          ...(chat?.variant === "telegram" && { requireSameThread: true }),
        });
        if (existingMessage && existingMessage.variant !== "customer-work") {
          if (providerSelection?.reasoning || attachedProduct) {
            throw new Error(
              "Conflict error. This request key belongs to another message",
            );
          }
          let message = existingMessage;
          if (chat?.variant === "telegram") {
            await messageCreate.assertSameTelegramMessage(existingMessage, {
              profileId: socialModuleProfileId,
              data: parsedBody.data ?? {},
              fingerprint,
            });
            message = await this.resumeAudioTranscription(
              message,
              attachmentScope,
            );
            await this.service.messageDelivery.handleTelegramRequest(
              existingMessage.id,
              id,
              authorization(c),
            );
          } else if (
            chat?.variant === "ai-chat" &&
            (files.length || getAudioTranscriptionMetadata(existingMessage)) &&
            (await messageCreate.isAuthoredBy(
              existingMessage.id,
              socialModuleProfileId,
            ))
          ) {
            message = await this.resumeAudioTranscription(
              message,
              attachmentScope,
            );
          }
          if (chat?.variant === "default") {
            await new History(this.service).assertReadable(
              attachmentScope,
              existingMessage.id,
            );
          }
          this.service.wakeMessage(existingMessage.id);
          c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
          return this.existingMessageResponse(
            c,
            message,
            attachmentScope,
            chat?.variant,
          );
        }
      }
      let replyToMessageId: string | null | undefined;
      if (parsedBody.data && "telegramReplyToMessageId" in parsedBody.data) {
        const telegramMessageId: unknown =
          parsedBody.data.telegramReplyToMessageId;
        delete parsedBody.data.telegramReplyToMessageId;
        replyToMessageId = null;
        if (chat?.variant === "telegram") {
          replyToMessageId = await resolveTelegramCustomerWorkReply(
            this.service,
            {
              customerId: id,
              chatId: socialModuleChatId,
              threadId: socialModuleThreadId,
              telegramMessageId,
            },
          );
        }
      }
      const workMessage = await this.service.customerWork.messageFromThread({
        senderAccessToken: authorization(c),
        customerId: id,
        chatId: socialModuleChatId,
        threadId: socialModuleThreadId,
        profileId: socialModuleProfileId,
        text: parsedBody.data?.description,
        ...(replyToMessageId !== undefined && { replyToMessageId }),
        ...(requestMetadata ? { metadata: requestMetadata } : {}),
        ...(attachedProduct && { attachedProduct }),
        sourceSystemId: sourceSystemId || undefined,
        hasAttachments: files.length > 0,
        ...(files.length ? { attachments: files } : {}),
      });
      if (workMessage) {
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        return c.json({
          data: {
            ...projectCustomerWorkAttachments(workMessage),
            authorProfileIds: [socialModuleProfileId],
            attachments: [],
          },
        });
      }
      if (attachedProduct) {
        throw new Error(
          "Validation error. A product question requires a consultation",
        );
      }
      if (providerSelection?.reasoning) {
        throw new Error(
          "Validation error. Reasoning effort is unavailable for this conversation",
        );
      }

      operation.stage = "message.prepare";

      if (parsedBody.data && "threadId" in parsedBody.data) {
        delete parsedBody.data.threadId;
      }

      const attachments = new ChatAttachments(this.service);
      if (
        chat?.variant === "default" ||
        (files.length && attachments.usesPrivateStorage(chat?.variant))
      ) {
        const result = await attachments.create({
          ...attachmentScope,
          data: parsedBody.data ?? {},
          files,
          ...(sourceSystemId && {
            findExisting: () =>
              this.findExistingBySourceSystemId({
                sourceSystemId,
                socialModuleChatId,
                socialModuleThreadId,
              }),
          }),
        });
        if (!result.privateAttachments) {
          return this.existingMessageResponse(
            c,
            result.message,
            attachmentScope,
            chat?.variant,
          );
        }
        if (shouldAwaitSocialMessageNotification(result.message.metadata)) {
          await new TelegramMessageDelivery(this.service).waitForReceipt(
            result.message,
            socialModuleChatId,
            socialModuleThreadId,
          );
        }
        // The automatic transcription path sends audio to an external provider.
        // Leave private group recordings inside the project.
        return c.json({
          data: {
            ...result.message,
            authorProfileIds: [socialModuleProfileId],
            attachments: [],
            privateAttachments: result.privateAttachments,
          },
        });
      }

      operation.stage = "attachment.validate";
      if (files.length) {
        if (chat?.variant === "ai-chat") {
          try {
            assertSupportedChatAttachments(files, "message");
            for (const file of files) {
              assertKnowledgeAttachmentBytes({
                bytes: new Uint8Array(await file.arrayBuffer()),
                name: file.name,
                mimeType: file.type,
              });
            }
          } catch (error) {
            throw new Error(
              `Validation error. ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
      }

      operation.stage = "message.persist";
      const created = await messageCreate.create({
        ...attachmentScope,
        chatVariant: chat?.variant,
        sourceSystemId: sourceSystemId || undefined,
        fingerprint,
        data: parsedBody.data ?? {},
        files,
      });
      let socialModuleMessage = created.message;
      if (created.existing) {
        if (chat?.variant === "telegram") {
          socialModuleMessage = await this.resumeAudioTranscription(
            socialModuleMessage,
            attachmentScope,
          );
          await this.service.messageDelivery.handleTelegramRequest(
            socialModuleMessage.id,
            id,
            authorization(c),
          );
        } else if (
          chat?.variant === "ai-chat" &&
          (files.length ||
            getAudioTranscriptionMetadata(socialModuleMessage)) &&
          (await messageCreate.isAuthoredBy(
            socialModuleMessage.id,
            socialModuleProfileId,
          ))
        ) {
          socialModuleMessage = await this.resumeAudioTranscription(
            socialModuleMessage,
            attachmentScope,
          );
        }
        this.service.wakeMessage(socialModuleMessage.id);
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        return this.existingMessageResponse(
          c,
          socialModuleMessage,
          attachmentScope,
          chat?.variant,
        );
      }

      operation.stage = "message.read";
      const savedAttachments = await this.readAttachments(
        socialModuleMessage.id,
      );
      socialModuleMessage = await this.resumeAudioTranscription(
        socialModuleMessage,
        attachmentScope,
        savedAttachments,
      );

      if (chat?.variant === "telegram") {
        await this.service.messageDelivery.handleTelegramRequest(
          socialModuleMessage.id,
          id,
          authorization(c),
        );
      }
      if (shouldAwaitSocialMessageNotification(socialModuleMessage.metadata)) {
        await new TelegramMessageDelivery(this.service).waitForReceipt(
          socialModuleMessage,
          socialModuleChatId,
          socialModuleThreadId,
        );
      }

      return c.json({
        data: {
          ...socialModuleMessage,
          authorProfileIds: [socialModuleProfileId],
          attachments: savedAttachments,
        },
      });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async readAttachments(
    messageId: string,
  ): Promise<IFileStorageModuleFile[]> {
    const links =
      await this.service.modules.social.messagesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [{ column: "messageId", method: "eq", value: messageId }],
          },
        },
      });
    if (!links?.length) {
      return [];
    }
    const files = await this.service.modules.fileStorage.file.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: links.map((link) => link.fileStorageModuleFileId),
            },
          ],
        },
      },
    });
    const filesById = new Map(files?.map((file) => [file.id, file]));
    return [...links]
      .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
      .flatMap((link) => {
        const file = filesById.get(link.fileStorageModuleFileId);
        return file ? [file] : [];
      });
  }

  private async resumeAudioTranscription(
    message: ISocialModuleMessage,
    scope: {
      subjectId: string;
      profileId: string;
      chatId: string;
      threadId: string;
    },
    attachments?: IFileStorageModuleFile[],
  ) {
    const fileStorageModuleFiles =
      attachments ?? (await this.readAttachments(message.id));
    return this.audioTranscriptionService.prepareAndRun({
      fileStorageModuleFiles,
      rbacModuleSubjectId: scope.subjectId,
      socialModuleChatId: scope.chatId,
      socialModuleMessage: message,
      socialModuleProfileId: scope.profileId,
      socialModuleThreadId: scope.threadId,
    });
  }

  private async existingMessageResponse(
    c: Context,
    message: ISocialModuleMessage,
    scope: {
      subjectId: string;
      profileId: string;
      chatId: string;
      threadId: string;
    },
    chatVariant?: string,
  ) {
    if (chatVariant === "default" || chatVariant === "order-support") {
      const privateAttachments = await new ChatMessages(
        this.service,
      ).privateAttachmentDescriptions(scope, message);
      if (privateAttachments.length) {
        return c.json({ data: { ...message, privateAttachments } });
      }
    }
    return c.json({ data: message });
  }

  async findExistingBySourceSystemId(
    props: Parameters<MessageCreate["findExistingBySourceSystemId"]>[0],
  ) {
    return new MessageCreate(this.service).findExistingBySourceSystemId(props);
  }

  async resolveTargetThreadId(props: {
    socialModuleChatId: string;
    pathSocialModuleThreadId?: string;
    requestedThreadId?: string;
  }): Promise<string> {
    if (props.pathSocialModuleThreadId) {
      if (
        props.requestedThreadId &&
        props.requestedThreadId !== props.pathSocialModuleThreadId
      ) {
        throw new Error(
          "Validation error. threadId in path does not match threadId in payload",
        );
      }

      await this.service.socialModuleChatLifecycleAssertThreadBelongsToChat({
        socialModuleChatId: props.socialModuleChatId,
        socialModuleThreadId: props.pathSocialModuleThreadId,
      });

      return props.pathSocialModuleThreadId;
    }

    if (props.requestedThreadId) {
      throw new Error(
        "Validation error. threadId must be provided in route path",
      );
    }

    const defaultThread =
      await this.service.socialModuleChatLifecycleEnsureDefaultThreadForChat({
        socialModuleChatId: props.socialModuleChatId,
      });

    return defaultThread.id;
  }
}
