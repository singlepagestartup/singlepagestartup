import { createHash } from "node:crypto";
import { v5 } from "uuid";
import type { ITelegramCommandTopicUpdate } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as ISocialModuleThread } from "@sps/social/models/thread/sdk/model";
import { Service as ChatGrants } from "../../../startup/social-module/chat/grants";
import type { Service as SubjectService } from "../../index";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";
import {
  canMirrorTelegramTopic,
  createTelegramForumTopic,
  editTelegramForumTopic,
  TelegramForumTopicRejected,
  validateTelegramForumTopic,
} from "../forum-topic";

const retryWindowMs = 7 * 24 * 60 * 60 * 1000;

interface ITopicAttemptBase {
  fingerprint: string;
  scope: string;
}

interface ITopicConfirmation extends ITopicAttemptBase {
  status: "confirmed";
  sourceSystemId: string;
  needsRename: boolean;
}

type TopicAttempt =
  | (ITopicAttemptBase & { status: "dispatching" | "unknown" | "rejected" })
  | ITopicConfirmation
  | (ITopicAttemptBase & { status: "complete"; socialModuleThreadId: string });

interface ICommandTopicInput {
  subjectId: string;
  socialModuleChatId: string;
  title: string;
  update: ITelegramCommandTopicUpdate;
}

export class Service {
  constructor(protected readonly subject: SubjectService) {}

  async execute(input: ICommandTopicInput): Promise<ISocialModuleThread> {
    const expiresAt = new Date(input.update.messageDate * 1000 + retryWindowMs);
    if (
      expiresAt.getTime() <= Date.now() ||
      !Number.isFinite(expiresAt.getTime())
    ) {
      throw new Error(
        "Validation error. Telegram update is outside its retry window",
      );
    }

    const scope = v5(
      `${"telegram-command-topic"}:${input.update.botId}:${input.update.updateId}`,
      v5.URL,
    );
    const social = this.subject.modules.social;
    const action = this.subject.module.action;
    const claim = await this.subject.repository.withTelegramTopicLock(
      scope,
      async () => {
        await this.subject.socialModuleChatLifecycleAssertSubjectOwnsChat({
          subjectId: input.subjectId,
          socialModuleChatId: input.socialModuleChatId,
        });
        const chat = await social.chat.findById({
          id: input.socialModuleChatId,
        });
        if (!chat || !canMirrorTelegramTopic({ socialModuleChat: chat })) {
          throw new Error("Not found error. Telegram chat is unavailable");
        }
        const fingerprint = createHash("sha256")
          .update(
            JSON.stringify([
              input.subjectId,
              chat.id,
              chat.sourceSystemId,
              input.title,
              input.update.messageDate,
            ]),
          )
          .digest("hex");
        const [existing] = await action.find({
          params: {
            filters: {
              and: [
                {
                  column: "variant",
                  method: "eq",
                  value: "telegram-command-topic",
                },
                { column: "payload->>scope", method: "eq", value: scope },
              ],
            },
          },
        });
        if (existing) {
          const attempt = existing.payload as TopicAttempt | null;
          if (
            existing.variant !== "telegram-command-topic" ||
            attempt?.fingerprint !== fingerprint
          ) {
            throw new Error(
              "Conflict error. Telegram update belongs to another topic request",
            );
          }
          if (
            attempt.status === "dispatching" ||
            attempt.status === "unknown"
          ) {
            throw new Error(
              "Conflict error. Telegram topic creation needs reconciliation",
            );
          }
          if (attempt.status === "complete" || attempt.status === "confirmed") {
            return { chat, attempt, actionId: existing.id };
          }
        }

        validateTelegramForumTopic({
          socialModuleChat: chat,
          title: input.title,
        });
        const payload = {
          type: "telegram-command-topic",
          status: "dispatching" as const,
          fingerprint,
          scope,
        };
        if (existing) {
          await action.update({ id: existing.id, data: { payload } });
          return { chat, attempt: payload, actionId: existing.id };
        }
        const created = await action.create({
          data: { variant: "telegram-command-topic", expiresAt, payload },
        });
        return { chat, attempt: payload, actionId: created.id };
      },
    );

    if (claim.attempt.status === "complete") {
      return this.readResult(
        input.socialModuleChatId,
        claim.attempt.socialModuleThreadId,
      );
    }

    let confirmed: ITopicConfirmation;
    if (claim.attempt.status === "confirmed") {
      confirmed = claim.attempt;
    } else {
      let topic;
      try {
        topic = await createTelegramForumTopic({
          socialModuleChat: claim.chat,
          title: input.title,
          renameIfNeeded: false,
        });
        if (
          !Number.isSafeInteger(topic.message_thread_id) ||
          topic.message_thread_id <= 0
        ) {
          throw new Error("Telegram returned an invalid topic ID");
        }
      } catch (error) {
        const rejected = error instanceof TelegramForumTopicRejected;
        await action.update({
          id: claim.actionId,
          data: {
            payload: {
              type: "telegram-command-topic",
              fingerprint: claim.attempt.fingerprint,
              scope,
              status: rejected ? "rejected" : "unknown",
            },
          },
        });
        if (rejected) {
          throw error;
        }
        throw new Error(
          "Conflict error. Telegram topic creation needs reconciliation",
        );
      }
      confirmed = {
        status: "confirmed",
        scope,
        fingerprint: claim.attempt.fingerprint,
        sourceSystemId: String(topic.message_thread_id),
        needsRename: topic.name !== input.title,
      };
      await action.update({
        id: claim.actionId,
        data: { payload: { type: "telegram-command-topic", ...confirmed } },
      });
    }

    if (confirmed.needsRename) {
      try {
        await editTelegramForumTopic({
          socialModuleChat: claim.chat,
          title: input.title,
          messageThreadId: confirmed.sourceSystemId,
        });
      } catch (error) {
        if (
          !(error instanceof TelegramForumTopicRejected) ||
          !/topic.not.modified/i.test(error.message)
        ) {
          throw error;
        }
      }
    }

    return this.subject.repository.withTelegramTopicLock(scope, async () => {
      await this.subject.socialModuleChatLifecycleAssertSubjectOwnsChat({
        subjectId: input.subjectId,
        socialModuleChatId: input.socialModuleChatId,
      });
      const latest = await action.findById({ id: claim.actionId });
      const attempt = latest?.payload as TopicAttempt | undefined;
      if (attempt?.status === "complete") {
        return this.readResult(
          input.socialModuleChatId,
          attempt.socialModuleThreadId,
        );
      }
      if (attempt?.status !== "confirmed") {
        throw new Error(
          "Conflict error. Telegram topic creation needs reconciliation",
        );
      }
      const thread = await this.subject.repository.withChatSettingsLock(
        input.socialModuleChatId,
        async () => {
          const placement = await social.chatsToThreads.find(
            criteria({ chatId: input.socialModuleChatId }),
          );
          const ids = placement.map((link) => link.threadId);
          if (ids.length) {
            const records = await social.thread.find(
              inIds("id", ids, { sourceSystemId: attempt.sourceSystemId }),
            );
            const existing = records[0];
            if (existing) {
              return existing;
            }
          }
          const created = await social.thread.create({
            data: {
              title: input.title,
              variant: "telegram",
              sourceSystemId: attempt.sourceSystemId,
              slug: `telegram-thread-${input.socialModuleChatId}-${attempt.sourceSystemId}`,
            },
          });
          const relation = await social.chatsToThreads.create({
            data: {
              chatId: input.socialModuleChatId,
              threadId: created.id,
              variant: "telegram",
            },
          });
          await new ChatGrants(this.subject).newThread(
            input.socialModuleChatId,
            created.id,
            relation.id,
          );
          return created;
        },
      );
      await action.update({
        id: claim.actionId,
        data: {
          payload: {
            type: "telegram-command-topic",
            status: "complete",
            scope,
            fingerprint: attempt.fingerprint,
            socialModuleThreadId: thread.id,
          },
        },
      });
      return thread;
    });
  }

  private async readResult(chatId: string, threadId: string) {
    await this.subject.socialModuleChatLifecycleAssertThreadBelongsToChat({
      socialModuleChatId: chatId,
      socialModuleThreadId: threadId,
    });
    const thread = await this.subject.modules.social.thread.findById({
      id: threadId,
    });
    if (!thread) {
      throw new Error("Not found error. Telegram topic is unavailable");
    }
    return thread;
  }
}
