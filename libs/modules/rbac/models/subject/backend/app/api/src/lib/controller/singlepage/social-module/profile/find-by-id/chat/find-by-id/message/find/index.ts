import {
  CHAT_THREAD_MESSAGES_PAGE_SIZE,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { Context } from "hono";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../service";
import { Service as Membership } from "../../../../../../../../../service/startup/social-module/chat/membership";
import { getHttpErrorType } from "@sps/backend-utils";
import { Service as History } from "../../../../../../../../../service/startup/social-module/chat/history";
import { Service as SocialModuleChatMessages } from "../../../../../../../../../service/startup/social-module/chat/messages";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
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

      const socialModuleThreadId = c.req.param("socialModuleThreadId");

      const scope = {
        subjectId: id,
        profileId: socialModuleProfileId,
        chatId: socialModuleChatId,
      };
      await new Membership(this.service).assertProfileCanAccessChat(scope);
      const history = new History(this.service);
      const after = await history.start(scope, "read");
      const boundary = after
        ? [{ column: "createdAt", method: "gt" as const, value: after }]
        : [];
      const parsedQuery = c.get("parsedQuery");
      const limit = parsedQuery?.limit || CHAT_THREAD_MESSAGES_PAGE_SIZE;
      const offset = parsedQuery?.offset || 0;
      const orderBy = parsedQuery?.orderBy;

      if (socialModuleThreadId) {
        await this.service.socialModuleChatLifecycleAssertThreadBelongsToChat({
          socialModuleChatId,
          socialModuleThreadId,
        });

        const reader = new SocialModuleChatMessages(this.service);
        if (parsedQuery?.populate === "attachment-index") {
          const data = await withConsistencySnapshot(() =>
            reader.threadAttachmentIndex(
              socialModuleThreadId,
              {
                subjectId: id,
                profileId: socialModuleProfileId,
                chatId: socialModuleChatId,
                threadId: socialModuleThreadId,
              },
              after,
            ),
          );
          return c.json({ data });
        }
        const messageId = c.req.query("attachmentMessageId");
        if (messageId !== undefined && !z.uuid().safeParse(messageId).success) {
          throw new Error("Validation error. Invalid attachment message ID");
        }
        const socialModuleThreadsToMessages =
          await this.service.modules.social.threadsToMessages.find({
            params: {
              filters: {
                and: [
                  {
                    column: "threadId",
                    method: "eq",
                    value: socialModuleThreadId,
                  },
                  ...boundary,
                  ...(messageId
                    ? [
                        {
                          column: "messageId",
                          method: "eq" as const,
                          value: messageId,
                        },
                      ]
                    : []),
                ],
              },
              limit,
              offset,
              orderBy,
            },
          });

        if (!socialModuleThreadsToMessages?.length) {
          return c.json({
            data: [],
          });
        }

        const socialModuleMessages =
          await this.service.modules.social.message.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: socialModuleThreadsToMessages.map(
                      (socialModuleThreadsToMessage) => {
                        return socialModuleThreadsToMessage.messageId;
                      },
                    ),
                  },
                ],
              },
              orderBy,
            },
          });

        const messages = await reader.enrich(
          await history.visible(
            { ...scope, threadId: socialModuleThreadId },
            after,
            socialModuleMessages,
          ),
          {
            subjectId: id,
            profileId: socialModuleProfileId,
            chatId: socialModuleChatId,
            threadId: socialModuleThreadId,
          },
        );

        return c.json({
          data: messages,
        });
      }

      const supportMessageIds =
        await this.service.customerWork.orderSupport.messageIdsForChat(
          socialModuleChatId,
        );
      const socialModuleChatsToMessages =
        await this.service.modules.social.chatsToMessages.find({
          params: {
            filters: {
              and: [
                {
                  column: "chatId",
                  method: "eq",
                  value: socialModuleChatId,
                },
                ...boundary,
                ...(supportMessageIds.length
                  ? [
                      {
                        column: "messageId",
                        method: "notInArray" as const,
                        value: supportMessageIds,
                      },
                    ]
                  : []),
              ],
            },
            limit,
            offset,
            orderBy,
          },
        });

      if (!socialModuleChatsToMessages?.length) {
        return c.json({
          data: [],
        });
      }

      const socialModuleMessages =
        await this.service.modules.social.message.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: socialModuleChatsToMessages?.map(
                    (socialModuleChatsToMessage) => {
                      return socialModuleChatsToMessage.messageId;
                    },
                  ),
                },
              ],
            },
            orderBy,
          },
        });

      const messages = await new SocialModuleChatMessages(this.service).enrich(
        await history.visible(scope, after, socialModuleMessages),
        {
          subjectId: id,
          profileId: socialModuleProfileId,
          chatId: socialModuleChatId,
        },
      );

      return c.json({
        data: messages,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
