/**
 * BDD Suite: RBAC audio transcription service.
 *
 * Given: social messages can have audio files attached through file-storage.
 * When: RBAC creates an audio message.
 * Then: RBAC owns OpenAI transcription, message updates, and completion actions.
 */

const mockMessageUpdate = jest.fn();
const mockActionCreate = jest.fn();
const mockThreadFindById = jest.fn();
const mockThreadUpdate = jest.fn();
const mockTranscribeAudio = jest.fn();

const mockReadBytes = jest.fn();
const mockDownload = jest.fn();
jest.mock(
  "../../../../../../../../../../../../../../../../../shared/backend/utils/src/lib/outbound-url/transport",
  () => ({
    requestOutboundUrl: async (target, init, signal) => ({
      response: await mockDownload(
        target.url.href,
        init.method ?? "GET",
        signal,
      ),
      close: async () => undefined,
    }),
  }),
);
jest.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

jest.mock("@sps/shared-utils", () => {
  return {
    AUDIO_TRANSCRIPTION_ACTION_TYPE: "audio_transcription_completed",
    AUDIO_TRANSCRIPTION_DEFAULT_MODEL: "gpt-4o-transcribe",
    AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY: "telegramVoiceTranscription",
    AUDIO_TRANSCRIPTION_MAX_BYTES: 25 * 1024 * 1024,
    AUDIO_TRANSCRIPTION_METADATA_KEY: "audioTranscription",
    AUDIO_TRANSCRIPTION_SILENCE_MAX_VOLUME_DB: -25,
    AUDIO_TRANSCRIPTION_SILENCE_MEAN_VOLUME_DB: -40,
    OUTBOUND_URL_ALLOWED_ORIGINS: "",
    OUTBOUND_URL_TIMEOUT_MS: 30000,
    OUTBOUND_URL_MAX_RESPONSE_BYTES: 50 * 1024 * 1024,
    OPEN_AI_TRANSCRIPTION_MODEL: "gpt-4o-transcribe",
    RBAC_JWT_SECRET: "rbac-jwt-secret",
    RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: 3600,
    RBAC_SECRET_KEY: "rbac-secret",
  };
});

jest.mock("hono/jwt", () => {
  return {
    sign: jest.fn().mockResolvedValue("signed-jwt"),
  };
});

jest.mock("@sps/shared-third-parties", () => {
  return {
    OpenAI: jest.fn().mockImplementation(() => {
      return {
        transcribeAudio: (...args: unknown[]) => mockTranscribeAudio(...args),
      };
    }),
  };
});

jest.mock("@sps/rbac/models/subject/sdk/server", () => {
  return {
    api: {
      socialModuleProfileFindByIdChatFindByIdActionCreate: (
        ...args: unknown[]
      ) => mockActionCreate(...args),
      socialModuleChatFindByIdThreadUpdate: (...args: unknown[]) =>
        mockThreadUpdate(...args),
    },
  };
});

jest.mock("@sps/social/models/thread/sdk/server", () => {
  return {
    api: {
      findById: (...args: unknown[]) => mockThreadFindById(...args),
    },
  };
});

import {
  Service as AudioTranscriptionService,
  shouldSkipOrdinaryNotificationForAudioTranscription,
} from "./audio-transcription";
import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
} from "@sps/shared-utils";
import { OpenAI } from "@sps/shared-third-parties";
import { APIError } from "openai";

function transcriber() {
  let current: any;
  const message = {
    updateMetadataIfCurrent: async ({
      before,
      namespace,
      value,
      description,
    }: any) => {
      if (
        current &&
        current.metadata[namespace] !== before.metadata[namespace]
      ) {
        return;
      }
      current = {
        ...before,
        description: description ?? before.description,
        metadata: { ...before.metadata, [namespace]: value },
      };
      return mockMessageUpdate({ id: before.id, data: current });
    },
    findById: async () => current,
  };
  return new AudioTranscriptionService({
    modules: {
      social: { message },
      fileStorage: { file: { readBytes: mockReadBytes } },
    },
  } as never);
}

const flushBackgroundTasks = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("Given: RBAC audio transcription service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .spyOn(
        AudioTranscriptionService.prototype as any,
        "detectVolumeInDecibels",
      )
      .mockResolvedValue({ max: -2, mean: -19 });
    mockMessageUpdate.mockImplementation(async ({ data }) => data);
    mockThreadFindById.mockResolvedValue({
      id: "thread-1",
      sourceSystemId: "123",
      title: "Telegram topic 123",
    });
    mockTranscribeAudio.mockResolvedValue({
      metadata: {
        model: "gpt-4o-transcribe",
      },
      text: "transcribed audio",
    });
    mockDownload.mockImplementation(
      async () =>
        new Response("audio", { headers: { "content-type": "audio/ogg" } }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function processRecording(url: string) {
    await transcriber().prepareAndRun({
      fileStorageModuleFiles: [
        { id: "voice", file: url, mimeType: "audio/ogg", size: 1024 },
      ] as never,
      rbacModuleSubjectId: "buyer",
      socialModuleChatId: "chat",
      socialModuleProfileId: "profile",
      socialModuleThreadId: "thread",
      socialModuleMessage: {
        id: "message",
        metadata: {},
        description: "",
      } as never,
    });
    await flushBackgroundTasks();
    return mockMessageUpdate.mock.lastCall![0].data.metadata[
      AUDIO_TRANSCRIPTION_METADATA_KEY
    ];
  }

  it("reads a local recording through File Storage without contacting a remote server", async () => {
    mockReadBytes.mockResolvedValueOnce(Buffer.from("recording"));
    await processRecording("/files/voice.ogg");
    expect(mockReadBytes).toHaveBeenCalledWith(
      { file: "/files/voice.ogg" },
      { maxBytes: 25 * 1024 * 1024 },
    );
    expect(mockDownload).not.toHaveBeenCalled();
    const { file } = mockTranscribeAudio.mock.calls[0][0];
    expect(await file.text()).toBe("recording");
  });

  it("refuses a private address before downloading or transcribing a recording", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await processRecording("http://10.2.3.4/voice.ogg");
    expect(result.status).toBe("failed");
    expect(mockDownload).not.toHaveBeenCalled();
    expect(mockTranscribeAudio).not.toHaveBeenCalled();
  });

  it("records a validation failure before consuming a recording over 25 MiB", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockDownload.mockResolvedValueOnce(
      new Response(null, {
        headers: { "content-length": String(25 * 1024 * 1024 + 1) },
      }),
    );
    const result = await processRecording(
      "https://files.example.com/voice.ogg",
    );
    expect(result.status).toBe("failed");
    expect(result.error).toEqual({ category: "validation" });
    expect(mockTranscribeAudio).not.toHaveBeenCalled();
  });

  it("calls the provider once when concurrent requests both read an unclaimed message", async () => {
    const service = transcriber();
    const props = {
      fileStorageModuleFiles: [
        {
          id: "voice",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        },
      ],
      rbacModuleSubjectId: "buyer",
      socialModuleChatId: "chat",
      socialModuleProfileId: "profile",
      socialModuleThreadId: "thread",
      socialModuleMessage: { id: "message", metadata: {}, description: "" },
    };
    await Promise.all([
      service.prepareAndRun(props as never),
      service.prepareAndRun(props as never),
    ]);
    await flushBackgroundTasks();
    expect(mockTranscribeAudio).toHaveBeenCalledTimes(1);
    expect(mockActionCreate).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario
   * Given: a social message has an audio file attachment.
   * When: RBAC prepares transcription.
   * Then: it writes processing metadata, transcribes the file, and creates a generic completed action.
   */
  it("When: an audio attachment is prepared Then: OpenAI transcription is handled in RBAC", async () => {
    const service = transcriber();
    const result = await service.prepareAndRun({
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    });

    expect(
      (result.metadata as Record<string, unknown>)[
        AUDIO_TRANSCRIPTION_METADATA_KEY
      ],
    ).toMatchObject({
      status: "processing",
    });
    expect(
      shouldSkipOrdinaryNotificationForAudioTranscription(result as any),
    ).toBe(true);

    await flushBackgroundTasks();

    expect(mockTranscribeAudio).toHaveBeenCalledWith({
      file: expect.any(File),
      model: "gpt-4o-transcribe",
    });
    expect(mockMessageUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: "transcribed audio",
          metadata: expect.objectContaining({
            [AUDIO_TRANSCRIPTION_METADATA_KEY]: expect.objectContaining({
              agentTrigger: AUDIO_TRANSCRIPTION_ACTION_TYPE,
              status: "completed",
            }),
          }),
        }),
      }),
    );
    expect(mockActionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        options: {
          headers: {
            Authorization: "Bearer signed-jwt",
          },
        },
        params: {
          socialModuleThreadId: "thread-1",
        },
        data: {
          payload: expect.objectContaining({
            type: AUDIO_TRANSCRIPTION_ACTION_TYPE,
          }),
        },
      }),
    );
    expect(mockThreadUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          title: "transcribed audio",
        },
        options: {
          headers: {
            Authorization: "Bearer signed-jwt",
          },
        },
        socialModuleThreadId: "thread-1",
      }),
    );
  });

  /**
   * BDD Scenario
   * Given: Telegram stores an Ogg voice note with the .oga extension.
   * When: RBAC sends the file to OpenAI for transcription.
   * Then: it normalizes the upload name to .ogg while preserving the stored file.
   */
  it("When: an OGA voice attachment is transcribed Then: OpenAI receives an OGG filename", async () => {
    const service = transcriber();

    await service.prepareAndRun({
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.oga",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    });

    await flushBackgroundTasks();

    const upload = mockTranscribeAudio.mock.calls[0][0] as { file: File };

    expect(upload.file.name).toBe("voice.ogg");
    expect(upload.file.type).toBe("audio/ogg");
  });

  /**
   * BDD Scenario
   * Given: OpenAI transcription fails.
   * When: RBAC handles the background task.
   * Then: it logs the API-side error and stores only safe failed metadata.
   */
  it("When: OpenAI transcription fails Then: raw error text is not stored as message text", async () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    jest.mocked(OpenAI).mockImplementationOnce(() => {
      throw new Error("Configuration error. OPEN_AI_API_KEY is not set");
    });
    const service = transcriber();

    const props = {
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    };
    await service.prepareAndRun(props);

    await flushBackgroundTasks();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Audio transcription failed",
      expect.objectContaining({
        message: "Configuration error. OPEN_AI_API_KEY is not set",
      }),
    );
    expect(mockMessageUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: "",
          metadata: expect.objectContaining({
            [AUDIO_TRANSCRIPTION_METADATA_KEY]: expect.objectContaining({
              error: {
                category: "transcription",
                retryable: true,
              },
              status: "failed",
            }),
          }),
        }),
      }),
    );

    const failed = mockMessageUpdate.mock.lastCall![0].data;
    await service.prepareAndRun({ ...props, socialModuleMessage: failed });
    await flushBackgroundTasks();

    expect(mockTranscribeAudio).toHaveBeenCalledTimes(1);
    expect(mockMessageUpdate.mock.lastCall![0].data.description).toBe(
      "transcribed audio",
    );

    consoleErrorSpy.mockRestore();
  });

  it.each([401, 429])(
    "resumes from the rejected attachment after OpenAI returns HTTP %s",
    async (status) => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      mockTranscribeAudio
        .mockResolvedValueOnce({ text: "first", metadata: {} })
        .mockRejectedValueOnce(
          APIError.generate(status, undefined, "rejected", new Headers()),
        )
        .mockResolvedValueOnce({ text: "second", metadata: {} });
      const service = transcriber();
      const props = {
        fileStorageModuleFiles: ["first", "second"].map((id) => ({
          id,
          file: `https://files.example.com/${id}.ogg`,
          mimeType: "audio/ogg",
          size: 1024,
        })) as never,
        rbacModuleSubjectId: "buyer",
        socialModuleChatId: "chat",
        socialModuleProfileId: "profile",
        socialModuleThreadId: "thread",
        socialModuleMessage: {
          id: "message",
          metadata: {},
          description: "",
        } as never,
      };

      await service.prepareAndRun(props);
      await flushBackgroundTasks();
      const failed = mockMessageUpdate.mock.lastCall![0].data;
      await Promise.all([
        service.prepareAndRun({ ...props, socialModuleMessage: failed }),
        service.prepareAndRun({ ...props, socialModuleMessage: failed }),
      ]);
      await flushBackgroundTasks();

      expect(
        mockTranscribeAudio.mock.calls.map(([{ file }]) => file.name),
      ).toEqual(["first.ogg", "second.ogg", "second.ogg"]);
      expect(mockMessageUpdate.mock.lastCall![0].data.description).toBe(
        "first\n\nsecond",
      );
    },
  );

  it.each([
    ["a lost response", new TypeError("connection lost")],
    ["HTTP 408", APIError.generate(408, undefined, "timeout", new Headers())],
  ])(
    "retains an unknown outcome on replay after %s",
    async (_scenario, failure) => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      mockTranscribeAudio.mockRejectedValueOnce(failure);
      const service = transcriber();
      const props = {
        fileStorageModuleFiles: [
          {
            id: "voice",
            file: "https://files.example.com/voice.ogg",
            mimeType: "audio/ogg",
            size: 1024,
          },
        ] as never,
        rbacModuleSubjectId: "buyer",
        socialModuleChatId: "chat",
        socialModuleProfileId: "profile",
        socialModuleThreadId: "thread",
        socialModuleMessage: {
          id: "message",
          metadata: {},
          description: "",
        } as never,
      };

      await service.prepareAndRun(props);
      await flushBackgroundTasks();
      const failed = mockMessageUpdate.mock.lastCall![0].data;
      await expect(
        service.prepareAndRun({ ...props, socialModuleMessage: failed }),
      ).resolves.toMatchObject({
        metadata: {
          [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
            status: "failed",
            error: { category: "outcome-unknown" },
          },
        },
      });

      expect(mockTranscribeAudio).toHaveBeenCalledTimes(1);
    },
  );
  /**
   * BDD Scenario
   * Given: an attached voice note carries no audible speech.
   * When: RBAC prepares transcription.
   * Then: the provider is never called and the message fails with a silence category.
   */
  it("When: the audio is silent Then: transcription is skipped and marked as silence", async () => {
    jest
      .spyOn(
        AudioTranscriptionService.prototype as any,
        "detectVolumeInDecibels",
      )
      .mockResolvedValue({ max: -33.5, mean: -50.9 });

    const service = transcriber();

    await service.prepareAndRun({
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    });

    await flushBackgroundTasks();

    expect(mockTranscribeAudio).not.toHaveBeenCalled();
    expect(mockActionCreate).not.toHaveBeenCalled();
    expect(mockMessageUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: "",
          metadata: expect.objectContaining({
            [AUDIO_TRANSCRIPTION_METADATA_KEY]: expect.objectContaining({
              error: {
                category: "silence",
              },
              status: "failed",
            }),
          }),
        }),
      }),
    );
  });

  /**
   * BDD Scenario
   * Given: a mostly quiet recording holds one short spoken phrase.
   * When: RBAC prepares transcription.
   * Then: the loud moment keeps it out of the silence gate.
   */
  it("When: a quiet recording has a loud moment Then: it is still transcribed", async () => {
    jest
      .spyOn(
        AudioTranscriptionService.prototype as any,
        "detectVolumeInDecibels",
      )
      .mockResolvedValue({ max: -12, mean: -46 });

    const service = transcriber();

    await service.prepareAndRun({
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    });

    await flushBackgroundTasks();

    expect(mockTranscribeAudio).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario
   * Given: the peak level of an attachment cannot be measured.
   * When: RBAC prepares transcription.
   * Then: the audio is still transcribed instead of being discarded as silent.
   */
  it("When: the peak level is unknown Then: transcription still runs", async () => {
    jest
      .spyOn(
        AudioTranscriptionService.prototype as any,
        "detectVolumeInDecibels",
      )
      .mockResolvedValue(undefined);

    const service = transcriber();

    await service.prepareAndRun({
      fileStorageModuleFiles: [
        {
          id: "file-1",
          file: "https://files.example.com/voice.ogg",
          mimeType: "audio/ogg",
          size: 1024,
        } as any,
      ],
      now: () => "2026-05-17T00:00:00.000Z",
      rbacModuleSubjectId: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleMessage: {
        id: "message-1",
        description: "",
        metadata: {},
      } as any,
      socialModuleProfileId: "profile-1",
      socialModuleThreadId: "thread-1",
    });

    await flushBackgroundTasks();

    expect(mockTranscribeAudio).toHaveBeenCalledTimes(1);
  });
});
