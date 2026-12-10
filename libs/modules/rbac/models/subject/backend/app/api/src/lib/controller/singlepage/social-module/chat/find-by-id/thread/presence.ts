import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../../../../service";
import { Service as Presence } from "../../../../../../service/singlepage/social-module/chat/presence";

export class Handler {
  constructor(private readonly subject: Service) {}
  async execute(c: Context) {
    try {
      c.header("Cache-Control", "private, no-store");
      const data = await new Presence(this.subject).forThread({
        subjectId: c.req.param("id")!,
        profileId: c.req.param("socialModuleProfileId")!,
        chatId: c.req.param("socialModuleChatId")!,
        threadId: c.req.param("socialModuleThreadId")!,
        sharedTaskId: c.get("sharedTaskThread")?.taskId,
      });
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
