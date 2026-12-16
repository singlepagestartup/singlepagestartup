import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../service";
import { Service as Membership } from "../../../../../../../service/startup/social-module/chat/membership";
import { getHttpErrorType } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      return await withConsistencySnapshot(async () => {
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
          throw new Error(
            "Validation error. No socialModuleProfileId provided",
          );
        }

        const subjectToSocialModuleProfiles =
          await this.service.module.subjectsToSocialModuleProfiles.find({
            params: {
              filters: {
                and: [
                  {
                    column: "subjectId",
                    method: "eq",
                    value: id,
                  },
                  {
                    column: "socialModuleProfileId",
                    method: "eq",
                    value: socialModuleProfileId,
                  },
                ],
              },
            },
          });

        if (!subjectToSocialModuleProfiles?.length) {
          throw new Error(
            "Authorization error. Requested social-module profile does not belong to subject",
          );
        }

        const socialModuleChatId = c.req.param("socialModuleChatId");

        if (!socialModuleChatId) {
          throw new Error("Validation error. No socialModuleChatId provided");
        }

        const socialModuleChat = await new Membership(this.service).findChat(
          {
            subjectId: id,
            profileId: socialModuleProfileId,
            chatId: socialModuleChatId,
          },
          "read",
        );
        return this.response(c, socialModuleChat, id);
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  protected async response(
    c: Context,
    chat: ISocialModuleChat,
    subjectId: string,
  ): Promise<Response> {
    const data = await this.service.socialChatSettings.detail(chat, {
      subjectId,
      viewerProfileId: c.req.param("socialModuleProfileId"),
      includeParticipants: c.req.query("includeParticipants") === "true",
      staff: Boolean(c.get("taskChatStaff")),
      readTaskSettings: Boolean(c.get("readTaskChatSettings")),
      sharedThread: c.get("sharedTaskThread"),
    });
    return c.json({ data });
  }
}
