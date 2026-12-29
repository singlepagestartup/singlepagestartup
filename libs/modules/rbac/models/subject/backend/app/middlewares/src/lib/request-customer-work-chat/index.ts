import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { PRIVATE_RESPONSE_CONTEXT_KEY } from "@sps/shared-utils";

import type { TChatSettingsOperation } from "@sps/rbac/models/subject/sdk/model/src/lib/chat-access";

interface IService {
  assertChatAccess(input: {
    subjectId: string;
    chatId: string;
    threadId?: string;
    viewerProfileId?: string;
    edit: boolean;
    targetProfileId?: string;
    settingsOperation?: TChatSettingsOperation;
  }): Promise<
    | "staff"
    | void
    | {
        staff: boolean;
        taskChatScope: unknown;
        readTaskChatSettings?: boolean;
        isOrderSupport?: boolean;
        isPlacedOrderSupport?: boolean;
        sharedTaskThread?: { taskId: string; threadId: string };
      }
  >;
}

export class Middleware {
  constructor(private readonly customerWork: IService) {}

  init(edit: boolean, settingsOperation?: TChatSettingsOperation) {
    return createMiddleware(async (c, next) => {
      try {
        const subjectId = c.req.param("id");
        const chatId = c.req.param("socialModuleChatId");
        c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
        c.header("Cache-Control", "private, no-store");
        if (!subjectId || !chatId) {
          throw new Error(
            "Validation error. Subject and chat IDs are required",
          );
        }

        const threadId = c.req.param("socialModuleThreadId");
        const targetProfileId = c.req.param("targetSocialModuleProfileId");
        const viewerProfileId = c.req.param("socialModuleProfileId");
        const access = await this.customerWork.assertChatAccess({
          subjectId,
          chatId,
          threadId,
          edit,
          ...(settingsOperation ? { settingsOperation } : {}),
          ...(targetProfileId ? { targetProfileId } : {}),
          ...(viewerProfileId ? { viewerProfileId } : {}),
        });
        if (access === "staff" || access?.staff) {
          c.set("taskChatStaff", true);
        }
        if (access && access !== "staff") {
          c.set("taskChatScope", access.taskChatScope);
          c.set("readTaskChatSettings", access.readTaskChatSettings);
          c.set("sharedTaskThread", access.sharedTaskThread);
          c.set("isOrderSupport", access.isOrderSupport);
        }
        return next();
      } catch (error) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }
    });
  }
}
