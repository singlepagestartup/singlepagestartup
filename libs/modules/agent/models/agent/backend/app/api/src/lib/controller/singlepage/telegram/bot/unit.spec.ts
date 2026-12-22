/**
 * BDD Suite: agent social message action routing.
 *
 * Given: social chat messages can be created through legacy chat routes or thread-aware chat routes.
 * When: the action logger forwards a message creation action to the agent telegram handler.
 * Then: Telegram processes explicit Social Actions. Subject handles published messages.
 */

jest.mock("@sps/shared-utils", () => {
  return {
    AUDIO_TRANSCRIPTION_ACTION_TYPE: "audio_transcription_completed",
    AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY: "telegramVoiceTranscription",
    AUDIO_TRANSCRIPTION_METADATA_KEY: "audioTranscription",
    normalizeRoutePath: (value?: string | null) => {
      const route = value?.trim() || "";

      if (!route) {
        return "";
      }

      if (route.startsWith("/")) {
        return route.split(/[?#]/, 1)[0];
      }

      return new URL(route).pathname;
    },
    RBAC_SECRET_KEY: "rbac-secret",
  };
});

import { Handler } from "./index";
import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
} from "@sps/shared-utils";

function createContext() {
  return {
    json: jest.fn((payload: unknown) => payload),
  } as any;
}

function createService() {
  const agentSocialModuleProfileHandler = jest
    .fn()
    .mockResolvedValue(undefined);
  const notificationMessageUpdate = jest.fn().mockResolvedValue(undefined);

  return {
    agentSocialModuleProfileHandler,
    notificationMessageDelete: jest.fn().mockResolvedValue(undefined),
    notificationMessageUpdate,
    modules: {
      rbac: {
        subject: { messageDelivery: { transcriptionCompleted: jest.fn() } },
      },
      social: {
        action: {
          findById: jest.fn().mockResolvedValue({
            id: "action-1",
            payload: {},
          }),
        },
        message: {
          findById: jest.fn().mockResolvedValue({
            id: "message-1",
            description: "Hello",
          }),
        },
        chatsToMessages: {
          find: jest.fn().mockResolvedValue([
            {
              chatId: "chat-1",
              messageId: "message-1",
            },
          ]),
        },
        chat: {
          findById: jest.fn().mockResolvedValue({
            id: "chat-1",
            sourceSystemId: "telegram-chat-1",
            variant: "telegram",
          }),
        },
        profilesToChats: {
          find: jest.fn().mockResolvedValue([
            {
              chatId: "chat-1",
              profileId: "sender-profile",
            },
            {
              chatId: "chat-1",
              profileId: "open-router-profile",
            },
          ]),
        },
        profile: {
          find: jest.fn().mockResolvedValue([
            {
              id: "sender-profile",
              variant: "default",
            },
            {
              id: "open-router-profile",
              slug: "open-router",
              variant: "artificial-intelligence",
            },
          ]),
        },
        profilesToMessages: {
          find: jest.fn().mockResolvedValue([
            {
              messageId: "message-1",
              profileId: "sender-profile",
            },
          ]),
        },
        messagesToFileStorageModuleFiles: {
          find: jest.fn().mockResolvedValue([]),
        },
        chatsToActions: {
          find: jest.fn().mockResolvedValue([
            {
              actionId: "action-1",
              chatId: "chat-1",
            },
          ]),
        },
        profilesToActions: {
          find: jest.fn().mockResolvedValue([
            {
              actionId: "action-1",
              profileId: "sender-profile",
            },
          ]),
        },
      },
    },
  } as any;
}

function createAction(route: string) {
  return {
    rbacModuleAction: {
      payload: {
        route,
        method: "POST",
        result: {
          data: {
            id: "message-1",
          },
        },
      },
    },
  } as any;
}

function createForwardedSocialAction(payload: Record<string, unknown>) {
  return {
    rbacModuleAction: {
      payload: {
        route:
          "/api/rbac/subjects/subject-1/social-module/profiles/sender-profile/chats/chat-1/actions",
        method: "POST",
        result: {
          data: {
            id: "action-1",
          },
        },
      },
    },
    socialModuleActionPayload: payload,
  } as any;
}

describe("Given: agent social message action routing", () => {
  it.each(["/messages", "/threads/thread-1/messages"])(
    "does not redispatch a captured Social POST %s",
    async (suffix) => {
      const service = createService();
      const handler = new Handler(service);
      const context = createContext();
      const event = createAction(
        "/api/rbac/subjects/subject-1/social-module/profiles/sender-profile/chats/chat-1" +
          suffix,
      );
      await handler.onAction(context, { data: event });
      expect(context.json).toHaveBeenCalledWith({ data: false });
      expect(
        service.modules.social.profilesToChats.find,
      ).not.toHaveBeenCalled();
      expect(service.agentSocialModuleProfileHandler).not.toHaveBeenCalled();
    },
  );

  /**
   * BDD Scenario
   * Given: an audio transcript update is marked completed with the explicit agent trigger.
   * When: the agent telegram handler processes the forwarded social action.
   * Then: it wakes the durable delivery of the original message.
   */
  it("wakes only the original parked delivery for a completed transcript", async () => {
    const service = createService();
    const forwardedAction = createForwardedSocialAction({
      type: AUDIO_TRANSCRIPTION_ACTION_TYPE,
      message: {
        id: "message-1",
        description: "transcribed voice text",
        metadata: {
          [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
            agentTrigger: AUDIO_TRANSCRIPTION_ACTION_TYPE,
            status: "completed",
          },
        },
      },
    });
    service.modules.social.action.findById.mockResolvedValue({
      id: "action-1",
      payload: forwardedAction.socialModuleActionPayload,
    });
    const handler = new Handler(service);
    const context = createContext();

    await handler.onAction(context, {
      data: forwardedAction,
    });

    expect(service.notificationMessageUpdate).not.toHaveBeenCalled();
    expect(service.agentSocialModuleProfileHandler).not.toHaveBeenCalled();
    expect(
      service.modules.rbac.subject.messageDelivery.transcriptionCompleted,
    ).toHaveBeenCalledWith("message-1");
    expect(context.json).toHaveBeenCalledWith({
      data: true,
    });
  });

  /**
   * BDD Scenario
   * Given: a normal message edit is forwarded as a generic update action.
   * When: the agent telegram handler processes the action.
   * Then: it updates the notification message and does not trigger an agent reply.
   */
  it("When: generic update action is logged Then: only notification update runs", async () => {
    const service = createService();
    const forwardedAction = createForwardedSocialAction({
      type: "update",
      message: {
        id: "message-1",
        description: "edited text",
      },
    });
    service.modules.social.action.findById.mockResolvedValue({
      id: "action-1",
      payload: forwardedAction.socialModuleActionPayload,
    });
    const handler = new Handler(service);
    const context = createContext();

    await handler.onAction(context, {
      data: forwardedAction,
    });

    expect(service.notificationMessageUpdate).toHaveBeenCalledWith({
      socialModuleChat: expect.objectContaining({
        id: "chat-1",
      }),
      socialModuleMessage: expect.objectContaining({
        id: "message-1",
      }),
    });
    expect(service.agentSocialModuleProfileHandler).not.toHaveBeenCalled();
    expect(context.json).toHaveBeenCalledWith({
      data: true,
    });
  });

  /**
   * BDD Scenario
   * Given: an audio transcription action has completed metadata but no transcript text.
   * When: the agent telegram handler processes the action.
   * Then: it does not trigger an agent reply.
   */
  it("When: completed audio action has empty text Then: automatic social profile handler is skipped", async () => {
    const service = createService();
    const forwardedAction = createForwardedSocialAction({
      type: AUDIO_TRANSCRIPTION_ACTION_TYPE,
      message: {
        id: "message-1",
        description: "",
        metadata: {
          [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
            agentTrigger: AUDIO_TRANSCRIPTION_ACTION_TYPE,
            status: "completed",
          },
        },
      },
    });
    service.modules.social.action.findById.mockResolvedValue({
      id: "action-1",
      payload: forwardedAction.socialModuleActionPayload,
    });
    const handler = new Handler(service);
    const context = createContext();

    await handler.onAction(context, {
      data: forwardedAction,
    });

    expect(service.notificationMessageUpdate).not.toHaveBeenCalled();
    expect(service.agentSocialModuleProfileHandler).not.toHaveBeenCalled();
    expect(context.json).toHaveBeenCalledWith({
      data: false,
    });
  });
  it("ignores a replayed legacy action containing a raw Telegram callback", async () => {
    const service = createService();
    const forwarded = createForwardedSocialAction({
      telegram: { callback_query: { data: "command_help" } },
    });
    service.modules.social.action.findById.mockResolvedValue({
      id: "action-1",
      payload: forwarded.socialModuleActionPayload,
    });
    await new Handler(service).onAction(createContext(), { data: forwarded });
    expect(service.agentSocialModuleProfileHandler).not.toHaveBeenCalled();
  });
});
