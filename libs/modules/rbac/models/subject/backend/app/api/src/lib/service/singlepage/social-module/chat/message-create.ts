import { createHash } from "node:crypto";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import type { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import type { IModel as ISocialModuleMessage } from "@sps/social/models/message/sdk/model";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import type { Service as SubjectService } from "../../index";
import { Service as Membership } from "../../../startup/social-module/chat/membership";
import { Service as Grants } from "../../../startup/social-module/chat/grants";

interface ICreateInput {
  subjectId: string;
  profileId: string;
  chatId: string;
  threadId: string;
  chatVariant?: string;
  sourceSystemId?: string;
  fingerprint?: string;
  data: Record<string, unknown>;
  files: File[];
}

export const telegramMessageFingerprintKey = "rbacTelegramMessageFingerprint";

export class Service {
  constructor(protected readonly service: SubjectService) {}

  async telegramFingerprint(data: Record<string, unknown>, files: File[]) {
    const metadata = data.metadata;
    if (
      metadata &&
      typeof metadata === "object" &&
      telegramMessageFingerprintKey in metadata
    ) {
      throw new Error(
        "Validation error. Telegram message metadata contains a reserved field",
      );
    }
    const attachments: [name: string, mimeType: string, digest: string][] = [];
    for (const file of files) {
      const bytes = await file.arrayBuffer();
      const digest = createHash("sha256")
        .update(new Uint8Array(bytes))
        .digest("hex");
      attachments.push([file.name, file.type, digest]);
    }
    return createHash("sha256")
      .update(
        JSON.stringify([data, attachments], (_key, value) => {
          if (value && typeof value === "object" && !Array.isArray(value)) {
            return Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((key) => [key, value[key]]),
            );
          }
          return value;
        }),
      )
      .digest("hex");
  }

  async assertSameTelegramMessage(
    message: ISocialModuleMessage,
    input: Pick<ICreateInput, "profileId" | "data" | "fingerprint">,
  ) {
    const authored = await this.isAuthoredBy(message.id, input.profileId);
    const savedFingerprint = message.metadata?.[telegramMessageFingerprintKey];
    const changed = savedFingerprint
      ? savedFingerprint !== input.fingerprint
      : (message.description ?? "") !== (input.data.description ?? "");
    if (!authored || changed) {
      throw new Error(
        "Conflict error. This Telegram request key belongs to another message",
      );
    }
  }

  async isAuthoredBy(messageId: string, profileId: string) {
    const authors = await this.service.modules.social.profilesToMessages.find({
      params: {
        filters: {
          and: [
            { column: "messageId", method: "eq", value: messageId },
            { column: "profileId", method: "eq", value: profileId },
          ],
        },
      },
    });
    return Boolean(authors?.length);
  }

  async create(
    input: ICreateInput,
  ): Promise<{ message: ISocialModuleMessage; existing: boolean }> {
    const options = { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY! } };
    const uploadedFiles: IFileStorageModuleFile[] = [];
    const telegramSource =
      input.chatVariant === "telegram" && input.sourceSystemId;
    for (const [index, file] of input.files.entries()) {
      let stored;
      if (telegramSource) {
        stored = await this.service.modules.fileStorage.file.createUpload({
          upload: { name: "file", file },
          metadata: { adminTitle: file.name },
          requestId: JSON.stringify([
            "rbac.telegram-message",
            input.chatId,
            input.profileId,
            telegramSource,
            index,
          ]),
        });
      } else {
        stored = await fileStorageModuleFileApi.create({
          data: { adminTitle: file.name, file },
          options,
        });
      }
      uploadedFiles.push(stored);
    }
    const result = await this.service.repository.withChatSettingsLock(
      input.chatId,
      async () => {
        const social = this.service.modules.social;
        await new Membership(this.service).assertProfileCanAccessChat(input);
        await this.service.customerWork.assertChatAccess({
          subjectId: input.subjectId,
          chatId: input.chatId,
          threadId: input.threadId,
          viewerProfileId: input.profileId,
          edit: false,
        });
        const chat = await social.chat.findById({ id: input.chatId });
        if (chat?.variant !== input.chatVariant) {
          throw new Error("Conflict error. The chat changed during submission");
        }
        await this.service.socialModuleChatLifecycleAssertThreadBelongsToChat({
          socialModuleChatId: input.chatId,
          socialModuleThreadId: input.threadId,
        });
        if (input.sourceSystemId) {
          const existing = await this.findExistingBySourceSystemId({
            sourceSystemId: input.sourceSystemId,
            socialModuleChatId: input.chatId,
            socialModuleThreadId: input.threadId,
            requireSameThread: input.chatVariant === "telegram",
          });
          if (existing) {
            if (input.chatVariant === "telegram") {
              await this.assertSameTelegramMessage(existing, input);
            }
            return { message: existing, existing: true };
          }
        }
        const data = {
          ...input.data,
          ...(input.sourceSystemId && { sourceSystemId: input.sourceSystemId }),
          ...(input.fingerprint && {
            metadata: {
              ...(input.data.metadata as Record<string, unknown> | undefined),
              [telegramMessageFingerprintKey]: input.fingerprint,
            },
          }),
        };
        const message = await social.message.create({ data });
        await social.chatsToMessages.create({
          data: { messageId: message.id, chatId: input.chatId },
        });
        await social.threadsToMessages.create({
          data: { messageId: message.id, threadId: input.threadId },
        });
        await social.profilesToMessages.create({
          data: { messageId: message.id, profileId: input.profileId },
        });
        for (const [orderIndex, file] of uploadedFiles.entries()) {
          await social.messagesToFileStorageModuleFiles.create({
            data: {
              messageId: message.id,
              fileStorageModuleFileId: file.id,
              orderIndex,
            },
          });
        }
        await new Grants(this.service).newMessage(input.chatId, message.id);
        return { message, existing: false };
      },
    );
    if (result.existing && !telegramSource) {
      await Promise.allSettled(
        uploadedFiles.map(({ id }) =>
          fileStorageModuleFileApi.delete({ id, options }),
        ),
      );
    }
    return result;
  }

  async findExistingBySourceSystemId(props: {
    sourceSystemId: string;
    socialModuleChatId: string;
    socialModuleThreadId: string;
    requireSameThread?: boolean;
  }): Promise<ISocialModuleMessage | undefined> {
    if (props.requireSameThread) {
      const placement =
        await this.service.chatHistoryRead.telegramMessageBySource(
          props.socialModuleChatId,
          props.socialModuleThreadId,
          props.sourceSystemId,
        );
      if (!placement) {
        return;
      }
      if (!placement.inThread) {
        throw new Error(
          "Conflict error. Telegram message belongs to another thread",
        );
      }
      const message = await this.service.modules.social.message.findById({
        id: placement.id,
      });
      return message ?? undefined;
    }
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
}
