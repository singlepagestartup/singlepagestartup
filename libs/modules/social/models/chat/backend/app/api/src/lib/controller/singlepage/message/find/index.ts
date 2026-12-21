import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../service";
import {
  type FindServiceProps,
  type IParseQueryMiddlewareGeneric,
  withRecordReadScope,
} from "@sps/shared-backend-api";
import {
  authorization,
  getHttpErrorType,
  rbacSecretMatches,
} from "@sps/backend-utils";
import {
  route,
  PLACED_ORDER_SUPPORT_CHAT_VARIANT,
} from "@sps/social/models/chat/sdk/model";
import { PLACED_ORDER_SUPPORT_MESSAGE_VARIANT } from "@sps/social/models/message/sdk/model";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(
    c: Context<IParseQueryMiddlewareGeneric>,
    _next: any,
  ): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization, Cookie");
    try {
      const id = c.req.param("id");
      const parsedQuery = c.var.parsedQuery;

      if (!id) {
        throw new Error("Validation error. Invalid id, id is required.");
      }

      const operator = rbacSecretMatches(authorization(c));
      const readMessages = async () => {
        if (!operator) {
          const [chat] = await this.service.find({
            params: {
              filters: { and: [{ column: "id", method: "eq", value: id }] },
              limit: 1,
            },
          });
          if (!chat || chat.variant === PLACED_ORDER_SUPPORT_CHAT_VARIANT) {
            throw new Error("Not Found error. This chat is unavailable");
          }
        }

        const chatsToMessages = await this.service.module.chatsToMessages.find({
          params: {
            filters: {
              and: [
                {
                  column: "chatId",
                  method: "eq",
                  value: id,
                },
              ],
            },
          },
        });

        if (!chatsToMessages?.length) {
          return [];
        }

        const messageIds = Array.from(
          new Set(chatsToMessages.map((item) => item.messageId)),
        );
        const existingMessageFilters = Array.isArray(parsedQuery?.filters?.and)
          ? parsedQuery.filters.and
          : [];

        const mergedParams: FindServiceProps["params"] = {
          orderBy: parsedQuery?.orderBy,
          offset: parsedQuery?.offset,
          limit: parsedQuery?.limit,
          filters: {
            and: [
              ...existingMessageFilters,
              {
                column: "id",
                method: "inArray",
                value: messageIds,
              },
            ],
          },
        };

        const messages = await this.service.module.message.find({
          params: operator
            ? mergedParams
            : {
                ...mergedParams,
                filters: {
                  and: [
                    ...(mergedParams.filters?.and ?? []),
                    {
                      column: "variant",
                      method: "ne",
                      value: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
                    },
                  ],
                },
              },
        });

        return messages;
      };
      const data = operator
        ? await readMessages()
        : await withRecordReadScope(
            route,
            c,
            readMessages,
            true,
            this.service.repository.appAssembly,
          );
      return c.json({ data });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
