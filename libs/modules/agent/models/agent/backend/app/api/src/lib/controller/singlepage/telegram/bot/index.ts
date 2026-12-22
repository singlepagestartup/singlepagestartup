import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
  normalizeRoutePath,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { IModel as IRbacModuleAction } from "@sps/rbac/models/action/sdk/model";
import { match } from "path-to-regexp";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const body = await c.req.parseBody();

      if (typeof body["data"] !== "string") {
        throw new Error(
          "Validation error. Invalid body. Expected body['data'] with type of JSON.stringify(...). Got: " +
            typeof body["data"],
        );
      }

      let data: {
        rbacModuleAction: IRbacModuleAction;
      };
      try {
        data = JSON.parse(body["data"]);
      } catch (error) {
        throw new Error(
          "Validation error. Invalid JSON in body['data']. Got: " +
            body["data"],
        );
      }

      await this.onAction(c, { data });

      return c.json({
        data: true,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);

      throw new HTTPException(status, { message, cause: details });
    }
  }

  async onAction(
    c: Context,
    props: {
      data: {
        rbacModuleAction: IRbacModuleAction;
      };
    },
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const template =
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profile.id]/chats/[social.chat.id]/actions".replace(
        /\[(.+?)\]/g,
        (_, p1) => `:${p1.replace(/[.\-]/g, "_")}`,
      );
    const matcher = match(template, {
      decode: decodeURIComponent,
      end: true,
    });

    const result = matcher(
      normalizeRoutePath(props.data.rbacModuleAction.payload?.route),
    );

    if (!result) {
      return c.json({
        data: false,
      });
    }

    if (
      !["POST", "PATCH", "DELETE"].includes(
        props.data.rbacModuleAction.payload?.method,
      )
    ) {
      return c.json({
        data: false,
      });
    }

    const actionId = props.data.rbacModuleAction.payload?.result?.data?.id;

    if (!actionId) {
      return c.json({
        data: false,
      });
    }

    let socialModuleAction;
    try {
      socialModuleAction = await this.service.modules.social.action.findById({
        id: actionId,
      });
    } catch (error) {
      return c.json({
        data: false,
      });
    }

    if (!socialModuleAction) {
      return c.json({
        data: false,
      });
    }

    const socialModuleChatsToActions =
      await this.service.modules.social.chatsToActions.find({
        params: {
          filters: {
            and: [
              {
                column: "actionId",
                method: "eq",
                value: socialModuleAction.id,
              },
            ],
          },
        },
      });

    if (!socialModuleChatsToActions?.length) {
      return c.json({
        data: false,
      });
    }

    const socialModuleChat = await this.service.modules.social.chat.findById({
      id: socialModuleChatsToActions[0].chatId,
    });

    if (!socialModuleChat) {
      return c.json({
        data: false,
      });
    }

    const actionPayload = socialModuleAction.payload as {
      type?: string;
      messageId?: string;
      messageSourceSystemId?: string | number;
      chatSourceSystemId?: string | number;
      message?: {
        description?: string | null;
        id?: string;
        metadata?: Record<string, unknown> | null;
        sourceSystemId?: string | null;
      };
    };

    if (actionPayload?.type === AUDIO_TRANSCRIPTION_ACTION_TYPE) {
      const socialModuleMessage = actionPayload.message;

      if (
        !socialModuleMessage?.id ||
        !socialModuleMessage.description?.trim() ||
        !this.isAudioTranscriptionCompletedMessage(socialModuleMessage)
      ) {
        return c.json({
          data: false,
        });
      }

      await this.service.modules.rbac.subject.messageDelivery.transcriptionCompleted(
        socialModuleMessage.id,
      );
      return c.json({ data: true });
    }

    if (actionPayload?.type === "update") {
      const socialModuleMessage = actionPayload.message;

      if (!socialModuleMessage?.id) {
        return c.json({
          data: false,
        });
      }

      await this.service.notificationMessageUpdate({
        socialModuleChat,
        socialModuleMessage: socialModuleMessage as any,
      });

      return c.json({
        data: true,
      });
    }

    if (actionPayload?.type === "delete") {
      const chatSourceSystemId = socialModuleChat.sourceSystemId;
      const messageSourceSystemId =
        actionPayload.message?.sourceSystemId || null;

      const messageId = actionPayload.message?.id;
      if (
        socialModuleChat.variant !== "telegram" ||
        !chatSourceSystemId ||
        !messageId
      ) {
        return c.json({
          data: false,
        });
      }

      await this.service.notificationMessageDelete({
        chatId: socialModuleChat.id,
        chatSourceSystemId,
        messageId,
        messageSourceSystemId,
      });

      return c.json({
        data: true,
      });
    }

    return c.json({ data: false });
  }

  protected isAudioTranscriptionCompletedMessage(message: {
    metadata?: Record<string, unknown> | null;
  }) {
    const metadata = message.metadata;

    if (!metadata || typeof metadata !== "object") {
      return false;
    }

    const audioTranscription =
      metadata[AUDIO_TRANSCRIPTION_METADATA_KEY] ||
      metadata[AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY];

    return Boolean(
      audioTranscription &&
      typeof audioTranscription === "object" &&
      (audioTranscription as Record<string, unknown>).status === "completed" &&
      (audioTranscription as Record<string, unknown>).agentTrigger ===
        AUDIO_TRANSCRIPTION_ACTION_TYPE,
    );
  }
}
