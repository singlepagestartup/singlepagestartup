import { getHttpErrorType } from "@sps/backend-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../service";

export class Handler {
  constructor(readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const socialModuleChatId = c.req.param("socialModuleChatId");

      if (!socialModuleChatId) {
        throw new Error("Validation error. No socialModuleChatId provided");
      }
      const chat = await this.service.modules.social.chat.findById({
        id: socialModuleChatId,
      });
      if (!chat || chat.variant === "hidden") {
        throw new Error("Not Found error. Chat is unavailable");
      }
      if (chat.variant === "store-employee") {
        const actorId = c.req.param("id") || "";
        const scope = await this.service.crmWorkspace.employees.scopeForChat(
          actorId,
          chat,
        );
        if (scope.actorProfileId !== c.req.param("socialModuleProfileId")) {
          throw new Error("Not Found error. Employee profile is unavailable");
        }
        const profile = await this.service.modules.social.profile.findById({
          id: scope.profileId,
        });
        return c.json({ data: profile ? [profile] : [] });
      }

      const manageableProfiles = await this.service.chatAgentManagement.execute(
        {
          subjectId: c.req.param("id") || "",
          chatId: socialModuleChatId,
        },
      );
      manageableProfiles.sort((left, right) => {
        const leftTitle = String(left.adminTitle || left.slug || left.id);
        const rightTitle = String(right.adminTitle || right.slug || right.id);

        return (
          leftTitle.localeCompare(rightTitle) ||
          String(left.id).localeCompare(String(right.id))
        );
      });

      return c.json({ data: manageableProfiles });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
