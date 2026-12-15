import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";
import { TelegramMessageDelivery } from "../../../../../../../../service/singlepage/telegram/message-delivery";
import { Service as AudioTranscriptionService } from "../../../../../../../../service/startup/social-module/chat/audio-transcription";
import { Service as ChatAttachments } from "../../../../../../../../service/startup/social-module/chat/attachments";
import { Service as History } from "../../../../../../../../service/startup/social-module/chat/history";
import { Service as ChatMessages } from "../../../../../../../../service/startup/social-module/chat/messages";
import {
  PRIVATE_RESPONSE_CONTEXT_KEY,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
  assertSupportedAiChatAttachments,
} from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../service";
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
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import {
  CRM_WORKSPACE_STAFF_MESSAGE_PREFIX,
  normalizeRbacAiReactionRequestMetadata,
  attachedProductReferenceSchema,
  type IAttachedProductReference,
  STORE_EMPLOYEE_CHAT_VARIANT,
} from "@sps/rbac/models/subject/sdk/model";
import { isStoreEmployeeTraining } from "@sps/crm/models/task/sdk/model";
import {
  PROVIDER_MODEL_SELECTION_METADATA_KEY,
  providerModelSelection,
  type IProviderModelSelection,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { projectCustomerWorkAttachments } from "../../../../../../../../service/singlepage/ecommerce/customer-work/media";
import { resolveTelegramCustomerWorkReply } from "../../../../../../../../service/singlepage/telegram/customer-work-reply";

export class Handler {
  service: Service;
  audioTranscriptionService = new AudioTranscriptionService();

  constructor(service: Service) {
    this.service = service;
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

      await this.assertProfileCanAccessChat({
        subjectId: id,
        socialModuleProfileId,
        socialModuleChatId,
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
      if (chat?.variant === STORE_EMPLOYEE_CHAT_VARIANT) {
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
      if (chat?.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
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
      if (sourceSystemId) {
        const existingMessage = await this.findExistingBySourceSystemId({
          sourceSystemId,
          socialModuleChatId,
          socialModuleThreadId,
        });
        if (existingMessage && existingMessage.variant !== "customer-work") {
          if (providerSelection?.reasoning || attachedProduct) {
            throw new Error(
              "Conflict error. This request key belongs to another message",
            );
          }
          if (chat?.variant === "telegram") {
            await this.service.messageDelivery.handleTelegramRequest(
              existingMessage.id,
              id,
              authorization(c),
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
            existingMessage,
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
            assertSupportedAiChatAttachments(files, "message");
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

      // Object storage work finishes before the short database transaction.
      operation.stage = "attachment.store";
      const uploadedFiles: IFileStorageModuleFile[] = [];
      for (const file of files) {
        const stored = await fileStorageModuleFileApi.create({
          data: { adminTitle: file.name, file },
          options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
        });
        uploadedFiles.push(stored);
      }
      operation.stage = "message.persist";
      let socialModuleMessage = await withConsistencyTransaction(
        getDrizzle({}),
        async () => {
          const message = await this.service.modules.social.message.create({
            data: parsedBody.data,
          });
          await this.service.modules.social.chatsToMessages.create({
            data: { messageId: message.id, chatId: socialModuleChatId },
          });
          await this.service.modules.social.threadsToMessages.create({
            data: { messageId: message.id, threadId: socialModuleThreadId },
          });
          await this.service.modules.social.profilesToMessages.create({
            data: { messageId: message.id, profileId: socialModuleProfileId },
          });
          for (const [orderIndex, file] of uploadedFiles.entries()) {
            await this.service.modules.social.messagesToFileStorageModuleFiles.create(
              {
                data: {
                  messageId: message.id,
                  fileStorageModuleFileId: file.id,
                  orderIndex,
                },
              },
            );
          }
          return message as ISocialModuleMessage;
        },
      );

      operation.stage = "message.read";
      const socialModuleMessagesToFileStorageModuleFiles =
        await this.service.modules.social.messagesToFileStorageModuleFiles.find(
          {
            params: {
              filters: {
                and: [
                  {
                    column: "messageId",
                    method: "eq",
                    value: socialModuleMessage.id,
                  },
                ],
              },
            },
          },
        );

      let fileStorageModuleFiles: IFileStorageModuleFile[] | undefined;

      if (socialModuleMessagesToFileStorageModuleFiles?.length) {
        fileStorageModuleFiles =
          await this.service.modules.fileStorage.file.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: socialModuleMessagesToFileStorageModuleFiles.map(
                      (socialModuleMessagesToFileStorageModuleFile) =>
                        socialModuleMessagesToFileStorageModuleFile.fileStorageModuleFileId,
                    ),
                  },
                ],
              },
            },
          });
      }

      socialModuleMessage = await this.audioTranscriptionService.prepareAndRun({
        fileStorageModuleFiles,
        rbacModuleSubjectId: id,
        socialModuleChatId,
        socialModuleMessage,
        socialModuleProfileId,
        socialModuleThreadId,
      });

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
          attachments: [...(socialModuleMessagesToFileStorageModuleFiles || [])]
            .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0))
            .flatMap((link) => {
              const file = fileStorageModuleFiles?.find(
                (file) => file.id === link.fileStorageModuleFileId,
              );
              return file ? [file] : [];
            }),
        },
      });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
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
    if (
      chatVariant === "default" ||
      chatVariant === PLACED_ORDER_SUPPORT_CHAT_VARIANT
    ) {
      const privateAttachments = await new ChatMessages(
        this.service,
      ).privateAttachmentDescriptions(scope, message);
      if (privateAttachments.length) {
        return c.json({ data: { ...message, privateAttachments } });
      }
    }
    return c.json({ data: message });
  }

  async findExistingBySourceSystemId(props: {
    sourceSystemId: string;
    socialModuleChatId: string;
    socialModuleThreadId: string;
  }): Promise<ISocialModuleMessage | undefined> {
    const messages = await this.service.modules.social.message.find({
      params: {
        filters: {
          and: [
            {
              column: "sourceSystemId",
              method: "eq",
              value: props.sourceSystemId,
            },
          ],
        },
      },
    });

    if (!messages?.length) {
      return;
    }

    const messageIds = messages.map((message) => message.id);

    const chatsToMessages =
      await this.service.modules.social.chatsToMessages.find({
        params: {
          filters: {
            and: [
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
              {
                column: "messageId",
                method: "inArray",
                value: messageIds,
              },
            ],
          },
        },
      });

    if (!chatsToMessages?.length) {
      return;
    }

    const messageIdsInChat = chatsToMessages
      .map((item) => item.messageId)
      .filter((id): id is string => Boolean(id));

    if (!messageIdsInChat.length) {
      return;
    }

    const threadsToMessages =
      await this.service.modules.social.threadsToMessages.find({
        params: {
          filters: {
            and: [
              {
                column: "threadId",
                method: "eq",
                value: props.socialModuleThreadId,
              },
              {
                column: "messageId",
                method: "inArray",
                value: messageIdsInChat,
              },
            ],
          },
        },
      });

    if (!threadsToMessages?.length) {
      return;
    }

    const messageIdsSet = new Set(
      threadsToMessages
        .map((threadToMessage) => threadToMessage.messageId)
        .filter((id): id is string => Boolean(id)),
    );

    return messages.find((message) => messageIdsSet.has(message.id));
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

  async assertProfileCanAccessChat(props: {
    subjectId: string;
    socialModuleProfileId: string;
    socialModuleChatId: string;
  }) {
    const socialModuleProfilesToChats =
      await this.service.modules.social.profilesToChats.find({
        params: {
          filters: {
            and: [
              {
                column: "profileId",
                method: "eq",
                value: props.socialModuleProfileId,
              },
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
            ],
          },
        },
      });

    if (socialModuleProfilesToChats?.length) {
      return;
    }

    if (await this.isSubjectAdmin(props.subjectId)) {
      return;
    }

    throw new Error(
      "Authorization error. Requested social-module chat does not belong to profile",
    );
  }

  async isSubjectAdmin(subjectId: string): Promise<boolean> {
    const subjectsToRoles = await this.service.module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            {
              column: "subjectId",
              method: "eq",
              value: subjectId,
            },
          ],
        },
      },
    });

    const roleIds =
      subjectsToRoles
        ?.map((subjectToRole) => subjectToRole.roleId)
        .filter((roleId): roleId is string => Boolean(roleId)) || [];

    if (!roleIds.length) {
      return false;
    }

    const roles = await this.service.module.role.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: roleIds,
            },
          ],
        },
      },
    });

    return Boolean(roles?.find((role) => role.slug === "admin"));
  }
}
