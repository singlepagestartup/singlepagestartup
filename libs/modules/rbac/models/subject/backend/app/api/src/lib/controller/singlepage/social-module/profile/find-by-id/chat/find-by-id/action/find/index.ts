import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { Service as History } from "../../../../../../../../../service/startup/social-module/chat/history";
import { Service as ActionPresentations } from "../../../../../../../../../service/startup/social-module/chat/actions";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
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
      await this.service.socialModuleChatLifecycleAssertSubjectOwnsChat({
        subjectId: id,
        socialModuleChatId,
      });

      const history = new History(this.service);
      const scope = {
        subjectId: id,
        profileId: socialModuleProfileId,
        chatId: socialModuleChatId,
      };
      const parsedQuery = c.get("parsedQuery");
      const limit = parsedQuery?.limit || 100;
      const offset = parsedQuery?.offset || 0;
      const orderBy = parsedQuery?.orderBy;
      const requestedThread = c.req.query("socialModuleThreadId")?.trim();
      const sharedThread = c.get("sharedTaskThread");
      if (
        requestedThread &&
        sharedThread &&
        requestedThread !== sharedThread.threadId
      ) {
        throw new Error("Not Found error. This discussion is unavailable");
      }
      const socialModuleThreadId = sharedThread?.threadId ?? requestedThread;

      if (socialModuleThreadId) {
        const socialModuleChatsToThreads =
          await this.service.modules.social.chatsToThreads.find({
            params: {
              filters: {
                and: [
                  {
                    column: "chatId",
                    method: "eq",
                    value: socialModuleChatId,
                  },
                  {
                    column: "threadId",
                    method: "eq",
                    value: socialModuleThreadId,
                  },
                ],
              },
            },
          });

        if (!socialModuleChatsToThreads?.length) {
          return c.json({
            data: [],
          });
        }

        const socialModuleThreadsToActions =
          await this.service.modules.social.threadsToActions.find({
            params: {
              filters: {
                and: [
                  {
                    column: "threadId",
                    method: "eq",
                    value: socialModuleThreadId,
                  },
                ],
              },
              limit,
              offset,
              orderBy,
            },
          });

        if (!socialModuleThreadsToActions?.length) {
          return c.json({
            data: [],
          });
        }

        const socialModuleActions =
          await this.service.modules.social.action.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: socialModuleThreadsToActions.map(
                      (socialModuleThreadsToAction) => {
                        return socialModuleThreadsToAction.actionId;
                      },
                    ),
                  },
                ],
              },
              orderBy,
            },
          });

        const actions = await new ActionPresentations(this.service).enrich(
          await history.actions(scope, socialModuleActions),
        );

        return c.json({
          data: actions,
        });
      }

      const socialModuleChatsToActions =
        await this.service.modules.social.chatsToActions.find({
          params: {
            filters: {
              and: [
                {
                  column: "chatId",
                  method: "eq",
                  value: socialModuleChatId,
                },
              ],
            },
            limit,
            offset,
            orderBy,
          },
        });

      if (!socialModuleChatsToActions?.length) {
        return c.json({
          data: [],
        });
      }

      const socialModuleActions = await this.service.modules.social.action.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: socialModuleChatsToActions?.map(
                    (socialModuleChatsToAction) => {
                      return socialModuleChatsToAction.actionId;
                    },
                  ),
                },
              ],
            },
            orderBy,
          },
        },
      );

      const actions = await new ActionPresentations(this.service).enrich(
        await history.actions(
          scope,
          socialModuleActions.filter((action) => action.variant !== "typing"),
        ),
      );

      return c.json({
        data: actions,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
