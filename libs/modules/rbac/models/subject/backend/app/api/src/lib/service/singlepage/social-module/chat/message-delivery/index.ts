import { AsyncLocalStorage } from "node:async_hooks";
import { getHttpErrorType, logger } from "@sps/backend-utils";
import { consistencyContext } from "@sps/shared-backend-api";
import {
  AUDIO_TRANSCRIPTION_ACTION_TYPE,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
} from "@sps/shared-utils";
import {
  getAudioTranscriptionMetadata,
  getAudioTranscriptionStatus,
  isEligibleAudioFile,
} from "../audio-transcription";
import { isSocialMessageExcludedFromOpenRouter } from "@sps/social/models/message/sdk/model";
import type { Service as Subject } from "../../../index";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";
import {
  Service as EmployeeTraining,
  employeeTrainingNote,
} from "../../../../startup/ecommerce/store/training";
import { TelegramMessageDelivery } from "../../../../startup/telegram/message-delivery";
import { MessageNotification } from "../../../../startup/social-module/chat/message-notification";

const channelSlug = "rbac-social-message-delivery";
const leaseSeconds = 120;
const maxConcurrentDeliveries = 12;
const transcriptionReviewAfterMs = 30 * 60 * 1000;

type Queue = Subject["modules"]["broadcast"]["channel"]["queue"];
type Job = Awaited<ReturnType<Queue["reserve"]>>[number];
type TelegramHandler = (
  subjectId: string,
  messageId: string,
) => Promise<void | { state: "queued" }>;
type SocialMessage = NonNullable<
  Awaited<ReturnType<Subject["modules"]["social"]["message"]["findById"]>>
>;
const automatedProfiles = new Set(["agent", "artificial-intelligence"]);

export class MessageDelivery {
  private readonly deliveryScope = new AsyncLocalStorage<MessageScope>();

  private timer?: ReturnType<typeof setTimeout>;
  private nextWakeAt = Infinity;

  private telegramMessage?: TelegramHandler;
  private telegramRequest?: (
    messageId: string,
    senderId: string,
    token: string,
  ) => Promise<void>;

  constructor(private readonly subject: Subject) {}

  configureTelegramMessage(
    handler: TelegramHandler,
    request?: MessageDelivery["telegramRequest"],
  ) {
    this.telegramMessage = handler;
    this.telegramRequest = request;
  }

  async handleTelegramRequest(
    messageId: string,
    senderId: string,
    token?: string,
  ) {
    if (token) await this.telegramRequest?.(messageId, senderId, token);
  }

  async transcriptionCompleted(messageId: string) {
    const message = await this.subject.modules.social.message.findById({
      id: messageId,
    });
    if (
      getAudioTranscriptionMetadata(message ?? undefined)?.agentTrigger ===
        AUDIO_TRANSCRIPTION_ACTION_TYPE &&
      getAudioTranscriptionStatus(message ?? undefined) === "completed"
    ) {
      await this.linked(messageId);
    }
  }

  private async audioState(message: SocialMessage) {
    const attempt = getAudioTranscriptionMetadata(message);
    if (
      attempt?.status === "processing" ||
      (attempt?.status === "failed" && attempt.error?.retryable === true)
    ) {
      return "waiting";
    }
    if (attempt?.status === "failed") {
      return "failed";
    }
    if (attempt?.status === "completed") {
      return "ready";
    }
    // The creation transaction may commit before the transcriber marks its input.
    const { social, fileStorage } = this.subject.modules;
    const links = await social.messagesToFileStorageModuleFiles.find(
      criteria({ messageId: message.id }),
    );
    if (!links.length) return "ready";
    const files = await fileStorage.file.publicMetadata(
      inIds(
        "id",
        links.map((link) => link.fileStorageModuleFileId),
      ),
    );
    return files.some(isEligibleAudioFile) ? "waiting" : "ready";
  }

  // API startup and commit callbacks both enter the owning queue. With no
  // unfinished deliveries there is no polling timer or scan of Social chats.
  start() {
    this.schedule(0);
  }

  private schedule(delay: number) {
    const next = Date.now() + delay;
    if (this.timer && this.nextWakeAt <= next) return;
    clearTimeout(this.timer);
    this.nextWakeAt = next;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.nextWakeAt = Infinity;
      void consistencyContext
        .exit(() => this.recover())
        .catch(() => {
          logger.warn("Social message queue recovery deferred");
          this.schedule(5000);
        });
    }, delay);
    this.timer.unref?.();
  }

  private async channel(create: boolean) {
    const channels = this.subject.modules.broadcast.channel;
    const query = criteria({ slug: channelSlug });
    const [existing] = await channels.find(query);
    if (existing || !create) return existing;
    return this.subject.repository.withSubjectLock(
      { subjectId: channelSlug },
      async () => {
        const [current] = await channels.find(query);
        return (
          current ??
          channels.create({
            data: { slug: channelSlug, title: "Social message delivery" },
          })
        );
      },
    );
  }

  // Called in the same transaction that creates the Social message. The signal
  // holds no addressee, authority, content or URL that can outlive its access.
  async publish(messageId: string) {
    const channel = await this.channel(true);
    await this.subject.modules.broadcast.channel.queue.publish({
      channelId: channel.id,
      key: messageId,
      payload: messageId,
      announce: false,
      stampPublication: true,
    });
    this.wake(messageId);
  }

  async threadLinked(threadId: string) {
    const placements = await this.subject.modules.social.threadsToMessages.find(
      criteria({ threadId }),
    );
    // The usual order creates the thread before its first message.
    for (const { messageId } of placements) await this.linked(messageId);
  }

  async linked(messageId: string) {
    await this.subject.repository.withSubjectLock(
      { subjectId: `social-message:${messageId}` },
      async () => {
        const channel = await this.channel(false);
        if (!channel) return;
        if (
          await this.subject.modules.broadcast.channel.queue.resumeUnstarted(
            channel.id,
            messageId,
          )
        )
          this.wake(messageId);
      },
    );
  }

  wake(messageId: string) {
    const run = async () => {
      void consistencyContext
        .exit(() => this.consume(messageId))
        .finally(() => this.start())
        .catch(() => {
          logger.warn("Social message delivery deferred", { messageId });
        });
    };
    const scope = consistencyContext.getStore();
    if (scope?.database) {
      // An unmanaged outer transaction can still roll back. The durable signal
      // is visible to recovery only when that outer owner commits.
      scope.commitEffects?.push(run);
    } else {
      void run();
    }
  }

  private async consume(messageId?: string) {
    const channel = await this.channel(false);
    if (!channel) return;
    const queue = this.subject.modules.broadcast.channel.queue;
    const jobs = await queue.reserve({
      channelId: channel.id,
      concurrency: maxConcurrentDeliveries,
      orderByLastAttempt: true,
      leaseSeconds,
      ...(messageId && {
        schedule: {
          keys: [messageId],
          select: (states, now) =>
            states.flatMap((state) =>
              state.key &&
              !state.finishedAt &&
              (!state.leaseUntil || state.leaseUntil <= now)
                ? [{ key: state.key, previous: state.receipt }]
                : [],
            ),
        },
      }),
    });
    await Promise.all(jobs.map((job) => this.deliverJob(queue, job)));
    return channel.id;
  }

  async recover() {
    const channelId = await this.consume();
    if (!channelId) return;
    const delay =
      await this.subject.modules.broadcast.channel.queue.nextDeliveryDelay(
        channelId,
        maxConcurrentDeliveries,
      );
    if (delay !== undefined) this.schedule(Math.max(100, delay));
  }

  private async deliverJob(queue: Queue, job: Job) {
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    try {
      const state = await this.subject.repository.withSubjectLock(
        { subjectId: `social-message:${job.key}` },
        async () => {
          const [signal] = await queue.states(job.channelId, [job.key]);
          const candidate = await this.scope(job.key, signal);
          if (candidate === undefined) {
            // A channel-only message has no thread delivery. The next committed
            // chat/thread/author link can resume this unstarted signal by key.
            await queue.acknowledge(job, undefined, true);
            return;
          }
          if (!(await queue.start(job))) return;
          return candidate;
        },
      );
      if (state === undefined) return;
      if (state) {
        heartbeat = setInterval(() => {
          void queue.renew(job, leaseSeconds).catch(() =>
            logger.warn("Social message lease renewal deferred", {
              messageId: job.key,
            }),
          );
        }, leaseSeconds * 500);
        heartbeat.unref?.();
        await this.finishDeliveredMessage(state);
        const outcomes = await this.deliveryScope.run(state, () =>
          Promise.allSettled([
            new TelegramMessageDelivery(this.subject).deliver(job.key, state),
            ...[...state.profiles.keys()].map((subjectId) =>
              this.subject.handleChatInput(subjectId, {
                kind: "message",
                id: job.key,
              }),
            ),
          ]),
        );
        if (
          outcomes.some(
            (outcome) =>
              outcome.status === "rejected" ||
              outcome.value?.state === "queued",
          )
        ) {
          await queue.renew(job, 5);
          return;
        }
        if (state.audio === "waiting") {
          const message = await this.subject.modules.social.message.findById({
            id: job.key,
          });
          const attempt = getAudioTranscriptionMetadata(message ?? undefined);
          if (
            message &&
            attempt?.status === "processing" &&
            attempt.attemptId &&
            attempt.startedAt
          ) {
            if (
              Date.now() - Date.parse(attempt.startedAt) <
              transcriptionReviewAfterMs
            ) {
              await queue.renew(job, 30);
              return;
            }
            // A process may die after the provider accepted the audio. A late
            // result must match the attempt and cannot overwrite a newer input.
            await this.subject.modules.social.message.updateMetadataIfCurrent({
              before: message,
              namespace: AUDIO_TRANSCRIPTION_METADATA_KEY,
              value: {
                ...attempt,
                status: "failed",
                error: { category: "outcome-unknown" },
                failedAt: new Date().toISOString(),
              },
            });
          }
          await this.subject.repository.withSubjectLock(
            { subjectId: `social-message:${job.key}` },
            async () => {
              const current =
                await this.subject.modules.social.message.findById({
                  id: job.key,
                });
              // A completion can commit while humans or the native transport are handling the item.
              // Serialize the last status read and suspension with the same link/update wake.
              if (current && (await this.audioState(current)) === "waiting")
                await queue.waitForUpdate(job);
              else await queue.release(job);
            },
          );
          return;
        }
      }
      await queue.acknowledge(job);
    } finally {
      clearInterval(heartbeat);
    }
  }

  async scope(
    messageId: string,
    signal?: { createdAt: Date; createdAtExact: string },
  ) {
    const { social, crm } = this.subject.modules;
    const [message, placements, chats, authors] = await Promise.all([
      social.message.findById({ id: messageId }),
      social.threadsToMessages.find(criteria({ messageId })),
      social.chatsToMessages.find(criteria({ messageId })),
      social.profilesToMessages.find(
        criteria({ messageId, variant: "default" }),
      ),
    ]);
    if (!message || ["hidden", "order-support"].includes(message.variant)) {
      return null;
    }
    if (
      placements.length > 1 ||
      chats.length > 1 ||
      placements[0]?.variant === "hidden" ||
      chats[0]?.variant === "hidden"
    )
      return null;
    const threadId = placements[0]?.threadId;
    const chatId = chats[0]?.chatId;
    if (!threadId || !chatId) return undefined;
    const [links, members, chat, thread] = await Promise.all([
      social.chatsToThreads.find(criteria({ threadId, chatId })),
      social.profilesToChats.find(criteria({ chatId })),
      social.chat.findById({ id: chatId }),
      social.thread.findById({ id: threadId }),
    ]);
    if (
      !chat ||
      !thread ||
      chat.variant === "hidden" ||
      chat.variant === "order-support" ||
      thread.variant === "hidden"
    )
      return null;
    if (!links.length) return undefined;
    if (links.every((link) => link.variant === "hidden")) return null;
    const system = isSocialMessageExcludedFromOpenRouter(message.metadata);
    if (!authors.length && !message.workReplyKey && !system) return undefined;
    // A caller can supply a historical createdAt on an ordinary Social import.
    // Queue publication is stamped by PostgreSQL and caps eligibility on replay.
    if (!signal) {
      const channel = await this.channel(false);
      if (channel) {
        [signal] = await this.subject.modules.broadcast.channel.queue.states(
          channel.id,
          [messageId],
        );
      }
    }
    const cutoff = signal?.createdAt ?? message.createdAt;
    const memberIds = members
      .filter(
        (member) => member.variant !== "hidden" && member.createdAt <= cutoff,
      )
      .map((member) => member.profileId);
    const [owners, memberProfiles] = memberIds.length
      ? await Promise.all([
          this.subject.module.subjectsToSocialModuleProfiles.find(
            inIds("socialModuleProfileId", memberIds),
          ),
          social.profile.find(inIds("id", memberIds)),
        ])
      : [[], []];
    const visibleProfiles = new Map(
      memberProfiles
        .filter((profile) => profile.variant !== "hidden")
        .map((profile) => [profile.id, profile.variant]),
    );
    const profiles = new Map<string, string[]>();
    for (const owner of owners) {
      const id = owner.socialModuleProfileId;
      const variant = visibleProfiles.get(id);
      if (!variant || owner.createdAt > cutoff) continue;
      const personal =
        owner.variant === "telegram-personal-ai-agent" &&
        variant === "artificial-intelligence";
      if (!personal && !["default", "telegram"].includes(owner.variant))
        continue;
      if (automatedProfiles.has(variant)) {
        const eligible = members.some(
          (member) =>
            member.profileId === id &&
            member.createdAt <= cutoff &&
            (personal
              ? member.variant === "telegram-personal-ai-agent" &&
                chat.variant === "telegram"
              : ["default", "telegram", "invited"].includes(member.variant) ||
                (chat.variant === "telegram" &&
                  variant === "agent" &&
                  member.variant === "telegram-system-agent")),
        );
        if (!eligible) continue;
      }
      const ids = profiles.get(owner.subjectId) ?? [];
      if (!ids.includes(owner.socialModuleProfileId))
        ids.push(owner.socialModuleProfileId);
      profiles.set(owner.subjectId, ids);
    }
    const support = await this.subject.customerWork.orderSupport.taskForThread(
      threadId,
      chatId,
    );
    const channel =
      !support &&
      (await social.threadsToCrmModuleTasks.forThread(threadId, chatId));
    const task =
      support?.task ??
      (channel
        ? await crm.task.findById({ id: channel.crmModuleTaskId })
        : undefined);
    if (channel && !task) return null;
    return {
      message,
      chatId,
      threadId,
      task,
      support: Boolean(support),
      system,
      profiles,
      publishedAt: signal?.createdAtExact,
      employeeChat: chat.variant === "store-employee",
      telegram: chat.variant === "telegram",
      audio:
        chat.variant === "telegram" &&
        !task &&
        !support &&
        message.variant !== "customer-work"
          ? await this.audioState(message)
          : undefined,
      visibleProfiles,
      authors: authors.map((author) => author.profileId),
    };
  }

  private async handleTelegram(
    subjectId: string,
    ids: string[],
    state: MessageScope,
  ) {
    const { message } = state;
    if (
      !state.telegram ||
      !state.publishedAt ||
      state.audio !== "ready" ||
      message.variant === "customer-work" ||
      !ids.some((id) =>
        automatedProfiles.has(state.visibleProfiles.get(id) ?? ""),
      )
    )
      return;
    const [author] = state.authors;
    if (
      state.authors.length !== 1 ||
      automatedProfiles.has(state.visibleProfiles.get(author) ?? "")
    )
      return;
    const senders = [...state.profiles].filter(([, profiles]) =>
      profiles.includes(author),
    );
    if (senders.length !== 1) return;
    const sender = await this.subject.findById({ id: senders[0][0] });
    if (!sender || sender.variant === "agent" || sender.variant === "hidden")
      return;
    if (state.system) {
      // A command already marked by the Telegram handler may recover only a
      // matching server receipt. The owning adapter checks that receipt.
      const source = message.metadata?.systemMessage?.source;
      if (
        source !== "agent.telegram.command" &&
        source !== "agent.telegram.assistant-conversation"
      )
        return;
    }
    // Module startup and message recovery can overlap. A native command waits
    // for the owning Telegram adapter without losing its durable signal.
    if (!this.telegramMessage)
      return { id: message.id, state: "queued" as const };
    const result = await this.telegramMessage(subjectId, message.id);
    return result ? { id: message.id, state: result.state } : undefined;
  }

  private async finishDeliveredMessage(state: MessageScope) {
    if (
      state.task &&
      !state.support &&
      !state.system &&
      state.message.variant === "customer-work" &&
      !state.message.workReplyKey
    ) {
      await this.subject.customerWork.finishDeliveredMessage(
        state.task,
        state.message.id,
      );
    }
  }

  async handle(subjectId: string, messageId: string) {
    const active = this.deliveryScope.getStore();
    const state =
      active?.message.id === messageId ? active : await this.scope(messageId);
    if (!state || state.message.id !== messageId) return;
    const ids = state.profiles.get(subjectId);
    if (!ids?.length || state.authors.some((id) => ids.includes(id))) return;
    if (!active) await this.finishDeliveredMessage(state);
    const { task, threadId, chatId, message } = state;
    const recipient = await this.subject.findById({ id: subjectId });
    if (!recipient) return;
    const humanProfileId = ids.find(
      (id) => !automatedProfiles.has(state.visibleProfiles.get(id) ?? ""),
    );
    if (
      !humanProfileId ||
      recipient.variant === "agent" ||
      (task?.assigneeKind === "ai" && task.assigneeId === subjectId)
    ) {
      if (state.support || message.workReplyKey) return;
      if (!task && state.employeeChat) {
        const question = message.description?.trim();
        if (
          state.system ||
          message.variant !== "customer-work" ||
          !question ||
          employeeTrainingNote(question) !== undefined ||
          state.authors.length !== 1
        ) {
          return;
        }
        const owners = [...state.profiles].filter(([, profiles]) =>
          profiles.includes(state.authors[0]),
        );
        if (owners.length !== 1) {
          return;
        }
        await new EmployeeTraining(this.subject).deliver(
          owners[0][0],
          subjectId,
          messageId,
        );
        return;
      }
      if (!task) return this.handleTelegram(subjectId, ids, state);
      if (state.system) return;
      return this.subject.executeAssignedMessage(
        subjectId,
        messageId,
        threadId,
      );
    }
    const recipientScope = {
      subjectId,
      profileId: humanProfileId,
      messageId,
      chatId,
      threadId,
    };
    if (await this.authorizeHuman(recipientScope, state))
      await new MessageNotification(this.subject).deliver(recipientScope);
  }

  // The notification worker uses this exact authorization again before sending
  // a delayed notice. It cannot dispatch AI or create another notification.
  async canNotifyHuman(
    recipient: Parameters<MessageNotification["deliver"]>[0],
  ): Promise<boolean> {
    try {
      const state = await this.scope(recipient.messageId);
      return Boolean(state && (await this.authorizeHuman(recipient, state)));
    } catch (error) {
      if ([403, 404].includes(getHttpErrorType(error).status)) return false;
      throw error;
    }
  }

  private async authorizeHuman(
    recipient: Parameters<MessageNotification["deliver"]>[0],
    state: MessageScope,
  ) {
    const { messageId, subjectId, profileId, chatId, threadId } = recipient;
    const ids = state.profiles.get(subjectId);
    if (
      !state.publishedAt ||
      messageId !== state.message.id ||
      chatId !== state.chatId ||
      threadId !== state.threadId ||
      !ids?.includes(profileId) ||
      state.authors.some((id) => ids.includes(id)) ||
      automatedProfiles.has(state.visibleProfiles.get(profileId) ?? "")
    )
      return false;
    try {
      const access = await this.subject.customerWork.assertChatAccess({
        subjectId,
        chatId,
        threadId,
        edit: false,
      });
      if (!state.task && access === "staff") return false;
    } catch (error) {
      if ([403, 404].includes(getHttpErrorType(error).status)) return false;
      throw error;
    }
    const task = state.task;
    const role = task?.customerId === subjectId ? "customer" : "active";
    // One statement verifies current membership, visibility, read receipts and
    // the assignment against the original revision, after the thread ACL check.
    return this.subject.chatActivityRead.canNotifyUnread(recipient, {
      cutoff: state.publishedAt,
      profiles: ids,
      support: state.support,
      ...(task &&
        !state.support && {
          task: {
            id: task.id,
            role,
            assignmentRevision: task.assignmentRevision,
          },
        }),
    });
  }
}

export type MessageScope = NonNullable<
  Awaited<ReturnType<MessageDelivery["scope"]>>
>;
