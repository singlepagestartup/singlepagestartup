import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, normalize } from "node:path";
import { api as rbacSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import type { Service as Subject } from "../../index";
import { createHash, randomUUID } from "node:crypto";
import { api as socialModuleThreadApi } from "@sps/social/models/thread/sdk/server";
import type { IModel as ISocialModuleMessage } from "@sps/social/models/message/sdk/model";
import type { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import { OpenAI } from "@sps/shared-third-parties";
import { APIError } from "openai";
import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_DEFAULT_MODEL,
  AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY,
  AUDIO_TRANSCRIPTION_MAX_BYTES,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
  AUDIO_TRANSCRIPTION_SILENCE_MAX_VOLUME_DB,
  AUDIO_TRANSCRIPTION_SILENCE_MEAN_VOLUME_DB,
  OPEN_AI_TRANSCRIPTION_MODEL,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { signJwt } from "@sps/backend-utils";

const AUDIO_EXTENSIONS = [
  "aac",
  "flac",
  "m4a",
  "mp3",
  "oga",
  "ogg",
  "opus",
  "wav",
  "webm",
];

type AudioTranscriptionStatus = "processing" | "completed" | "failed";

interface ITranscribedAudioFile {
  fileStorageModuleFileId: string;
  metadata: unknown;
  text: string;
}

interface IAudioTranscriptionMetadata {
  status?: unknown;
  agentTrigger?: unknown;
  inputDigest?: string;
  startedAt?: string;
  attemptId?: string;
  error?: { retryable?: boolean };
  confirmedParts?: ITranscribedAudioFile[];
}

export function getAudioTranscriptionMetadata(
  message?: Pick<ISocialModuleMessage, "metadata">,
): IAudioTranscriptionMetadata | undefined {
  const metadata = message?.metadata;

  if (!metadata || typeof metadata !== "object") {
    return;
  }

  const genericValue = metadata[AUDIO_TRANSCRIPTION_METADATA_KEY];
  const legacyValue = metadata[AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY];
  const value = genericValue || legacyValue;

  if (!value || typeof value !== "object") {
    return;
  }

  return value as IAudioTranscriptionMetadata;
}

export function getAudioTranscriptionStatus(
  message?: Pick<ISocialModuleMessage, "metadata">,
) {
  const metadata = getAudioTranscriptionMetadata(message);

  if (!metadata || !("status" in metadata)) {
    return;
  }

  return String(metadata.status || "");
}

export function shouldSkipOrdinaryNotificationForAudioTranscription(
  message: Pick<ISocialModuleMessage, "metadata">,
) {
  const status = getAudioTranscriptionStatus(message);

  return status === "processing" || status === "failed";
}

export function isEligibleAudioFile(file: IFileStorageModuleFile) {
  const mimeType = file.mimeType || "";
  const extension =
    file.extension ||
    file.file.split("?")[0].split(".").pop()?.toLowerCase() ||
    "";
  const isAudioOnlyWebm =
    mimeType === "video/webm" && !file.width && !file.height;
  const hasAudioExtension = AUDIO_EXTENSIONS.includes(extension.toLowerCase());

  return Boolean(
    mimeType.startsWith("audio/") ||
    isAudioOnlyWebm ||
    ((mimeType === "" ||
      mimeType === "application/octet-stream" ||
      mimeType === "application/ogg") &&
      hasAudioExtension),
  );
}

export class Service {
  constructor(private readonly subject: Subject) {}

  async prepareAndRun(props: {
    fileStorageModuleFiles?: IFileStorageModuleFile[];
    now?: () => string;
    rbacModuleSubjectId: string;
    socialModuleChatId: string;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleProfileId: string;
    socialModuleThreadId: string;
  }) {
    const audioFiles = (props.fileStorageModuleFiles || []).filter(
      isEligibleAudioFile,
    );

    if (!audioFiles.length) {
      return props.socialModuleMessage;
    }

    const now = props.now || (() => new Date().toISOString());
    const model =
      OPEN_AI_TRANSCRIPTION_MODEL || AUDIO_TRANSCRIPTION_DEFAULT_MODEL;
    const inputDigest = createHash("sha256")
      .update(
        JSON.stringify(
          audioFiles.map((file) => [
            file.id,
            file.updatedAt,
            file.file,
            file.size,
          ]),
        ),
      )
      .digest("hex");
    const prior = getAudioTranscriptionMetadata(props.socialModuleMessage);
    const sameInput = prior?.inputDigest === inputDigest || !prior?.inputDigest;
    if (sameInput && prior) {
      if (prior.status === "completed") {
        await this.subject.messageDelivery.transcriptionCompleted(
          props.socialModuleMessage.id,
        );
      }
      if (prior.status !== "failed" || prior.error?.retryable !== true) {
        return props.socialModuleMessage;
      }
    }
    const processingMessage = await this.updateMessageMetadata({
      inputDigest,
      attemptId: randomUUID(),
      metadata: this.buildMetadata({
        confirmedParts:
          prior?.inputDigest === inputDigest &&
          Array.isArray(prior.confirmedParts)
            ? prior.confirmedParts
            : undefined,
        files: audioFiles,
        model,
        now: now(),
        status: "processing",
      }),
      socialModuleMessage: props.socialModuleMessage,
    });

    if (!processingMessage) {
      const current = await this.subject.modules.social.message.findById({
        id: props.socialModuleMessage.id,
      });
      return current ?? props.socialModuleMessage;
    }

    void this.transcribeMessage({
      ...props,
      files: audioFiles,
      model,
      now,
      socialModuleMessage: processingMessage,
    }).catch((error) => {
      console.error("Audio transcription background task failed", {
        message:
          error instanceof Error
            ? error.message
            : String(error || "Unknown audio transcription error"),
        socialModuleMessageId: processingMessage.id,
      });
    });

    return processingMessage;
  }

  protected async transcribeMessage(props: {
    files: IFileStorageModuleFile[];
    model: string;
    now: () => string;
    rbacModuleSubjectId: string;
    socialModuleChatId: string;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleProfileId: string;
    socialModuleThreadId: string;
  }) {
    const previous = getAudioTranscriptionMetadata(props.socialModuleMessage);
    const transcriptions = [...(previous?.confirmedParts ?? [])];
    let providerStarted = false;
    try {
      const openAI = new OpenAI();
      for (const fileStorageModuleFile of props.files.slice(
        transcriptions.length,
      )) {
        const file = await this.readFileStorageModuleFile({
          fileStorageModuleFile,
        });

        this.assertFileSize({ file });

        await this.assertFileIsNotSilent({ file });

        providerStarted = true;
        const transcription = await openAI.transcribeAudio({
          file,
          model: props.model,
        });

        transcriptions.push({
          fileStorageModuleFileId: fileStorageModuleFile.id,
          metadata: transcription.metadata,
          text: transcription.text,
        });
        providerStarted = false;
      }

      const completedMessage = await this.updateMessageMetadata({
        description: transcriptions.map((item) => item.text).join("\n\n"),
        metadata: this.buildMetadata({
          files: props.files,
          model: props.model,
          now: props.now(),
          status: "completed",
          transcriptions: transcriptions.map((transcription) => {
            return {
              fileStorageModuleFileId: transcription.fileStorageModuleFileId,
              metadata: transcription.metadata,
            };
          }),
        }),
        socialModuleMessage: props.socialModuleMessage,
      });
      if (!completedMessage) {
        return;
      }
      const transcriptText = completedMessage.description || "";

      await this.renameFallbackThreadFromTranscription({
        rbacModuleSubjectId: props.rbacModuleSubjectId,
        socialModuleChatId: props.socialModuleChatId,
        socialModuleThreadId: props.socialModuleThreadId,
        transcriptText,
      });

      try {
        await this.createCompletedAction({
          rbacModuleSubjectId: props.rbacModuleSubjectId,
          socialModuleChatId: props.socialModuleChatId,
          socialModuleMessage: completedMessage,
          socialModuleProfileId: props.socialModuleProfileId,
          socialModuleThreadId: props.socialModuleThreadId,
        });
      } catch (error) {
        console.error("Audio transcription completion action failed", {
          message:
            error instanceof Error
              ? error.message
              : String(
                  error ||
                    "Unknown audio transcription completion action error",
                ),
          socialModuleMessageId: completedMessage.id,
          stage: "completion-action",
        });
      }
    } catch (error) {
      const rejected =
        error instanceof APIError &&
        error.status !== undefined &&
        error.status >= 400 &&
        error.status < 500 &&
        ![408, 409].includes(error.status);
      const retryable =
        rejected ||
        (!providerStarted &&
          !(error instanceof AudioTranscriptionValidationError));
      const category =
        providerStarted && !rejected
          ? "outcome-unknown"
          : this.getErrorCategory(error);

      console.error("Audio transcription failed", {
        category,
        message:
          error instanceof Error
            ? error.message
            : String(error || "Unknown audio transcription error"),
        socialModuleMessageId: props.socialModuleMessage.id,
        stage: "transcription",
      });

      await this.updateMessageMetadata({
        metadata: this.buildMetadata({
          error: {
            category,
            ...(retryable && { retryable: true }),
          },
          confirmedParts:
            retryable && transcriptions.length ? transcriptions : undefined,
          files: props.files,
          model: props.model,
          now: props.now(),
          status: "failed",
        }),
        socialModuleMessage: props.socialModuleMessage,
      });
    }
  }

  protected async createCompletedAction(props: {
    rbacModuleSubjectId: string;
    socialModuleChatId: string;
    socialModuleMessage: ISocialModuleMessage;
    socialModuleProfileId: string;
    socialModuleThreadId: string;
  }) {
    const authorization = await this.createSubjectAuthorizationHeader({
      rbacModuleSubjectId: props.rbacModuleSubjectId,
    });

    await rbacSubjectApi.socialModuleProfileFindByIdChatFindByIdActionCreate({
      id: props.rbacModuleSubjectId,
      socialModuleProfileId: props.socialModuleProfileId,
      socialModuleChatId: props.socialModuleChatId,
      params: {
        socialModuleThreadId: props.socialModuleThreadId,
      },
      data: {
        payload: {
          type: AUDIO_TRANSCRIPTION_ACTION_TYPE,
          message: props.socialModuleMessage,
        },
      },
      options: {
        headers: {
          Authorization: authorization,
        },
      },
    });
  }

  protected async renameFallbackThreadFromTranscription(props: {
    rbacModuleSubjectId: string;
    socialModuleChatId: string;
    socialModuleThreadId: string;
    transcriptText: string;
  }) {
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC_SECRET_KEY not set");
      }

      const title = this.buildThreadTitleFromTranscription({
        transcriptText: props.transcriptText,
      });

      if (!title) {
        return;
      }

      const socialModuleThread = await socialModuleThreadApi.findById({
        id: props.socialModuleThreadId,
        options: {
          headers: {
            "Cache-Control": "no-store",
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });

      if (
        !socialModuleThread ||
        !this.shouldRenameThreadFromTranscription({
          socialModuleThread,
        })
      ) {
        return;
      }

      const currentTitle = socialModuleThread.title?.trim();

      if (currentTitle === title) {
        return;
      }

      const authorization = await this.createSubjectAuthorizationHeader({
        rbacModuleSubjectId: props.rbacModuleSubjectId,
      });

      await rbacSubjectApi.socialModuleChatFindByIdThreadUpdate({
        id: props.rbacModuleSubjectId,
        socialModuleChatId: props.socialModuleChatId,
        socialModuleThreadId: props.socialModuleThreadId,
        data: {
          title,
        },
        options: {
          headers: {
            Authorization: authorization,
          },
        },
      });
    } catch (error) {
      console.error("Audio transcription thread rename failed", {
        message:
          error instanceof Error
            ? error.message
            : String(
                error || "Unknown audio transcription thread rename error",
              ),
        socialModuleThreadId: props.socialModuleThreadId,
        stage: "thread-rename",
      });
    }
  }

  protected shouldRenameThreadFromTranscription(props: {
    socialModuleThread: {
      sourceSystemId?: string | null;
      title?: string | null;
    };
  }) {
    const title = props.socialModuleThread.title?.trim();

    if (!title || title === "New Chat") {
      return true;
    }

    const sourceSystemId = props.socialModuleThread.sourceSystemId?.trim();

    if (sourceSystemId && title === `Telegram topic ${sourceSystemId}`) {
      return true;
    }

    return /^Telegram topic \d+$/.test(title);
  }

  protected buildThreadTitleFromTranscription(props: {
    transcriptText: string;
  }) {
    const text = props.transcriptText.replace(/\s+/g, " ").trim();

    if (!text || text.startsWith("/")) {
      return;
    }

    const title = text
      .replace(/[.!?]+$/g, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 3)
      .join(" ")
      .slice(0, 128)
      .trim();

    return title || undefined;
  }

  protected async createSubjectAuthorizationHeader(props: {
    rbacModuleSubjectId: string;
  }) {
    if (!RBAC_JWT_SECRET) {
      throw new Error("Configuration error. RBAC_JWT_SECRET not set");
    }

    if (!RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS) {
      throw new Error(
        "Configuration error. RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS not set",
      );
    }

    const token = await signJwt(
      {
        subjectId: props.rbacModuleSubjectId,
        type: "access",
        lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    return `Bearer ${token}`;
  }

  protected async updateMessageMetadata(props: {
    description?: string;
    metadata: Record<string, unknown>;
    socialModuleMessage: ISocialModuleMessage;
    inputDigest?: string;
    attemptId?: string;
  }) {
    const previous = getAudioTranscriptionMetadata(props.socialModuleMessage);
    const patch = props.metadata[AUDIO_TRANSCRIPTION_METADATA_KEY] as Record<
      string,
      unknown
    >;
    return this.subject.modules.social.message.updateMetadataIfCurrent({
      before: props.socialModuleMessage,
      description: props.description,
      namespace: AUDIO_TRANSCRIPTION_METADATA_KEY,
      value: {
        ...patch,
        inputDigest: props.inputDigest ?? previous?.inputDigest,
        attemptId: props.attemptId ?? previous?.attemptId,
      },
    });
  }

  protected buildMetadata(props: {
    confirmedParts?: ITranscribedAudioFile[];
    error?: {
      category: string;
      retryable?: boolean;
    };
    files: IFileStorageModuleFile[];
    model: string;
    now: string;
    status: AudioTranscriptionStatus;
    transcriptions?: {
      fileStorageModuleFileId: string;
      metadata: unknown;
    }[];
  }) {
    return {
      [AUDIO_TRANSCRIPTION_METADATA_KEY]: {
        agentTrigger:
          props.status === "completed"
            ? AUDIO_TRANSCRIPTION_ACTION_TYPE
            : undefined,
        completedAt: props.status === "completed" ? props.now : undefined,
        confirmedParts: props.confirmedParts,
        error: props.error,
        failedAt: props.status === "failed" ? props.now : undefined,
        files: props.files.map((file) => this.serializeFileStorageFile(file)),
        model: props.model,
        provider: "openai",
        startedAt: props.status === "processing" ? props.now : undefined,
        status: props.status,
        transcriptions: props.transcriptions,
      },
    };
  }

  protected serializeFileStorageFile(file: IFileStorageModuleFile) {
    return {
      extension: file.extension,
      file: file.file,
      id: file.id,
      mimeType: file.mimeType,
      size: file.size,
    };
  }

  protected getErrorCategory(error: unknown) {
    if (error instanceof AudioTranscriptionValidationError) {
      return error.category;
    }

    return "transcription";
  }

  protected assertFileSize(props: { file: File }) {
    if (props.file.size <= AUDIO_TRANSCRIPTION_MAX_BYTES) {
      return;
    }

    throw new AudioTranscriptionValidationError({
      category: "validation",
      message: `Audio file exceeds OpenAI transcription limit: ${props.file.size} bytes`,
    });
  }

  protected async assertFileIsNotSilent(props: { file: File }) {
    const volume = await this.detectVolumeInDecibels({ file: props.file });

    if (!volume) {
      return;
    }

    const isQuietThroughout =
      volume.mean <= AUDIO_TRANSCRIPTION_SILENCE_MEAN_VOLUME_DB;
    const hasNoLoudMoment =
      volume.max <= AUDIO_TRANSCRIPTION_SILENCE_MAX_VOLUME_DB;

    if (!isQuietThroughout || !hasNoLoudMoment) {
      return;
    }

    throw new AudioTranscriptionValidationError({
      category: "silence",
      message: `Audio carries no audible speech: mean ${volume.mean} dB, peak ${volume.max} dB`,
    });
  }

  /**
   * Returns the mean and peak levels of the recording, or undefined when they
   * cannot be measured. An unmeasurable file stays transcribable on purpose:
   * the gate only saves a provider call, it must never swallow real speech.
   */
  protected async detectVolumeInDecibels(props: { file: File }) {
    let directory: string | undefined;

    try {
      directory = await mkdtemp(join(tmpdir(), "sps-audio-transcription-"));

      const path = join(directory, "audio");

      await writeFile(path, new Uint8Array(await props.file.arrayBuffer()));

      const output = await this.runFfmpegVolumeDetect({ path });
      const mean = output.match(/mean_volume:\s*(-?\d+(?:\.\d+)?) dB/);
      const max = output.match(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/);

      if (!mean || !max) {
        return;
      }

      return {
        max: Number(max[1]),
        mean: Number(mean[1]),
      };
    } catch (error) {
      console.error("Audio transcription silence detection failed", {
        message:
          error instanceof Error
            ? error.message
            : String(error || "Unknown silence detection error"),
        stage: "silence-detection",
      });

      return;
    } finally {
      if (directory) {
        await rm(directory, { force: true, recursive: true }).catch(
          () => undefined,
        );
      }
    }
  }

  protected runFfmpegVolumeDetect(props: { path: string }) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(
        "ffmpeg",
        [
          "-hide_banner",
          "-nostdin",
          "-i",
          props.path,
          "-af",
          "volumedetect",
          "-f",
          "null",
          "-",
        ],
        {
          stdio: ["ignore", "ignore", "pipe"],
        },
      );
      const stderr: Buffer[] = [];

      child.stderr?.on("data", (chunk) => {
        stderr.push(Buffer.from(chunk));
      });

      child.on("error", reject);
      child.on("close", (code) => {
        const output = Buffer.concat(stderr).toString("utf8");

        if (code === 0) {
          resolve(output);
          return;
        }

        reject(new Error(`ffmpeg exited with code ${code}: ${output.trim()}`));
      });
    });
  }

  protected async readFileStorageModuleFile(props: {
    fileStorageModuleFile: IFileStorageModuleFile;
  }) {
    const source = props.fileStorageModuleFile.file;
    const transcriptionFile = this.getOpenAITranscriptionFileInfo(
      props.fileStorageModuleFile,
    );

    if (/^https?:\/\//i.test(source)) {
      const response = await fetch(source);

      if (!response.ok) {
        throw new Error(
          `Audio file download failed with status ${response.status}`,
        );
      }

      const responseType = response.headers.get("content-type") || "";
      const type =
        responseType && responseType !== "application/octet-stream"
          ? responseType
          : transcriptionFile.type;

      const audioBytes = await response.arrayBuffer();

      return new File([audioBytes], transcriptionFile.name, {
        type,
      });
    }

    const relativePath = normalize(source.replace(/^\/+/, ""));

    if (!relativePath || relativePath.startsWith("..")) {
      throw new Error("Validation error. Invalid file-storage path");
    }

    const candidates = [
      join(process.cwd(), "public", relativePath),
      join(process.cwd(), "apps/api/public", relativePath),
    ];

    let lastError: unknown;

    for (const candidate of candidates) {
      try {
        const buffer = await readFile(candidate);

        return new File([new Uint8Array(buffer)], transcriptionFile.name, {
          type: transcriptionFile.type,
        });
      } catch (error) {
        lastError = error;
      }
    }

    throw new Error(
      `Audio file could not be read from file-storage: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
    );
  }

  protected getOpenAITranscriptionFileInfo(file: IFileStorageModuleFile) {
    const fileName = this.getTranscriptionFileName(file);
    const extension = fileName.split("?")[0].split(".").pop()?.toLowerCase();
    const type = file.mimeType || "application/octet-stream";

    if (extension === "oga") {
      return {
        name: fileName.replace(/\.oga$/i, ".ogg"),
        type: "audio/ogg",
      };
    }

    return {
      name: fileName,
      type,
    };
  }

  protected getTranscriptionFileName(file: IFileStorageModuleFile) {
    const sourceName = basename(file.file.split("?")[0] || "audio");

    if (sourceName.includes(".")) {
      return sourceName;
    }

    return `${sourceName}.${file.extension || "bin"}`;
  }
}

class AudioTranscriptionValidationError extends Error {
  category: "validation" | "silence";

  constructor(props: { category: "validation" | "silence"; message: string }) {
    super(props.message);
    this.category = props.category;
  }
}
