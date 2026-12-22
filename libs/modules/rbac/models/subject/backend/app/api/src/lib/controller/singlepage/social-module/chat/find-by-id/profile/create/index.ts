import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { Service as Membership } from "../../../../../../../service/startup/social-module/chat/membership";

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

      const socialModuleChatId = c.req.param("socialModuleChatId");

      if (!socialModuleChatId) {
        throw new Error("Validation error. No socialModuleChatId provided");
      }

      await this.service.socialModuleChatLifecycleAssertSubjectOwnsChat({
        subjectId: id,
        socialModuleChatId,
      });

      const body = await c.req.parseBody();

      if (typeof body["data"] !== "string") {
        throw new Error(
          "Validation error. Invalid body. Expected body['data'] with type of JSON.stringify(...). Got: " +
            typeof body["data"],
        );
      }

      let data;
      try {
        data = JSON.parse(body["data"]);
      } catch (error) {
        throw new Error(
          "Validation error. Invalid JSON in body['data']. Got: " +
            body["data"],
        );
      }

      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Validation error. Invalid profile payload");
      }

      const agentSubjectId =
        typeof data.agentSubjectId === "string"
          ? data.agentSubjectId.trim()
          : undefined;
      const socialModuleProfileId =
        typeof data.socialModuleProfileId === "string"
          ? data.socialModuleProfileId.trim()
          : undefined;

      if (
        data.history !== undefined &&
        data.history !== "all" &&
        data.history !== "future"
      ) {
        throw new Error(
          "Validation error. Choose all messages or future messages",
        );
      }
      const taskChat = c.get("taskChatScope");
      if (taskChat) {
        const member =
          await this.service.crmWorkspace.chatSettings.addParticipant(
            taskChat,
            id,
            { profileId: socialModuleProfileId, agentSubjectId },
          );
        return c.json({ data: member });
      }

      const member = await new Membership(this.service).invite({
        subjectId: id,
        chatId: socialModuleChatId,
        profileId: socialModuleProfileId,
        agentSubjectId,
        history: data.history,
      });
      return c.json({ data: member });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
