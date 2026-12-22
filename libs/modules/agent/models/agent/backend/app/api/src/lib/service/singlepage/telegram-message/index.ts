import type { ITelegramButtonScope } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/buttons";
import type { IModel as SocialAction } from "@sps/social/models/action/sdk/model";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import { RBAC_JWT_SECRET } from "@sps/shared-utils";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service as Agent } from "../index";

const channelSlug = "agent-telegram-message-effects";
const context = new AsyncLocalStorage<{
  key: string;
  index: number;
  senderId: string;
  senderToken?: string;
}>();

function telegramSource(step: string | number) {
  const active = context.getStore();
  if (!active) return;
  if (!RBAC_JWT_SECRET)
    throw new Error("Configuration error. Telegram reply key is unavailable");
  return (
    "telegram-reply:" +
    createHmac("sha256", RBAC_JWT_SECRET)
      .update(JSON.stringify([active.key, step]))
      .digest("hex")
  );
}

export function telegramReplySource() {
  const active = context.getStore();
  if (active) return telegramSource(active.index++);
  return;
}

export function telegramCreatedThreadSlug() {
  return telegramSource("thread")?.replace(
    "telegram-reply:",
    "telegram-thread-",
  );
}

export function telegramMessageSenderId() {
  return context.getStore()?.senderId;
}

export function telegramCommandSender(subjectId: string) {
  const active = context.getStore();
  if (!active) return;
  if (active.senderId !== subjectId || !active.senderToken)
    throw new Error(
      "Forbidden error. Telegram command requires the sender's active session",
    );
  return active.senderToken;
}

export class TelegramMessage {
  private readonly request = new AsyncLocalStorage<{
    messageId: string;
    senderId: string;
    token?: string;
  }>();

  constructor(private readonly agent: Agent) {}

  async handleRequest(messageId: string, senderId: string, token: string) {
    const { rbac, social } = this.agent.modules;
    const state = await rbac.subject.messageDelivery.scope(messageId);
    if (
      !state?.telegram ||
      state.task ||
      state.support ||
      !state.publishedAt ||
      state.audio !== "ready" ||
      state.authors.length !== 1 ||
      !state.profiles.get(senderId)?.includes(state.authors[0]) ||
      ["hidden", "agent", "artificial-intelligence"].includes(
        state.visibleProfiles.get(state.authors[0]) ?? "hidden",
      )
    )
      return;
    const effect = await this.agent.telegramBotEffect(
      state.message.description,
      {
        chatId: state.chatId,
        threadId: state.threadId,
        senderProfileId: state.authors[0],
      },
    );
    if (!effect?.requiresSender) return;
    const bots = await social.profile.find({
      params: {
        filters: {
          and: [
            { column: "slug", method: "eq", value: "telegram-bot" },
            { column: "variant", method: "eq", value: "agent" },
          ],
        },
        limit: 2,
      },
    });
    if (bots.length !== 1) return;
    const [bot] = bots;
    if (!state.visibleProfiles.has(bot.id)) return;
    const owners = [...state.profiles].filter(([, ids]) =>
      ids.includes(bot.id),
    );
    if (owners.length !== 1 || owners[0][0] === senderId) return;
    const session = { messageId, senderId, token: token as string | undefined };
    try {
      const result = await this.request.run(session, () =>
        rbac.subject.handleMessage(owners[0][0], messageId),
      );
      if (result?.state === "queued")
        throw new Error("Unavailable error. Telegram command is in progress");
    } finally {
      session.token = undefined;
    }
  }

  private async channel(create: boolean) {
    const { broadcast, rbac } = this.agent.modules;
    const find = async () =>
      (
        await broadcast.channel.find({
          params: {
            filters: {
              and: [{ column: "slug", method: "eq", value: channelSlug }],
            },
            limit: 1,
          },
        })
      )[0];
    const existing = await find();
    if (existing || !create) return existing;
    return rbac.subject.repository.withSubjectLock(
      { subjectId: channelSlug },
      async () =>
        (await find()) ??
        broadcast.channel.create({
          data: { slug: channelSlug, title: "Telegram message operations" },
        }),
    );
  }

  async handle(subjectId: string, messageId: string) {
    const { rbac, social } = this.agent.modules;
    const state = await rbac.subject.messageDelivery.scope(messageId);
    if (
      !state?.telegram ||
      state.audio !== "ready" ||
      !state.publishedAt ||
      state.task ||
      state.support ||
      state.message.workReplyKey ||
      state.message.variant === "customer-work" ||
      state.authors.length !== 1
    )
      return;
    const [authorId] = state.authors;
    const ids = state.profiles.get(subjectId);
    if (
      !ids?.length ||
      ids.includes(authorId) ||
      !state.visibleProfiles.has(authorId) ||
      ["artificial-intelligence", "agent"].includes(
        state.visibleProfiles.get(authorId)!,
      )
    )
      return;
    const senders = [...state.profiles].filter(([, profiles]) =>
      profiles.includes(authorId),
    );
    if (senders.length !== 1) return;
    const senderId = senders[0][0];
    const [chat, author, recipient, candidates] = await Promise.all([
      social.chat.findById({ id: state.chatId }),
      social.profile.findById({ id: authorId }),
      rbac.subject.findById({ id: subjectId }),
      social.profile.find({
        params: {
          filters: { and: [{ column: "id", method: "inArray", value: ids }] },
        },
      }),
    ]);
    if (
      chat?.variant !== "telegram" ||
      !author ||
      !recipient ||
      recipient.variant === "hidden"
    )
      return;
    const profiles = candidates.filter((p) =>
      ["artificial-intelligence", "agent"].includes(p.variant),
    );
    if (profiles.length !== 1) return;
    const [profile] = profiles;
    const nativeBot =
      profile.slug === "telegram-bot" && profile.variant === "agent";
    if (recipient.variant !== "agent" && !nativeBot) return;
    const input = {
      shouldReplySocialModuleProfile: profile,
      socialModuleChat: chat,
      socialModuleMessage: state.message,
      socialModuleThreadId: state.threadId,
      messageFromSocialModuleProfile: author,
    };
    const effect = await this.agent.telegramMessageEffect(input, senderId);
    if (!effect) return;
    const session = this.request.getStore();
    if (session && !effect.requiresSender) return;
    const token =
      session?.messageId === messageId && session.senderId === senderId
        ? session.token
        : undefined;
    if (effect.requiresSender) {
      if (!token || !nativeBot) return;
      try {
        const sender = await rbac.subject.me({ token });
        if (sender?.id !== senderId || sender.variant !== "default") return;
      } catch (error) {
        if ([401, 403, 404].includes(getHttpErrorType(error).status)) return;
        throw error;
      }
    }
    return this.runEffect(
      subjectId + ":" + messageId,
      senderId,
      token,
      state.system,
      () => this.agent.agentSocialModuleProfileHandler(input, recipient),
    );
  }

  async handleButton(
    scope: ITelegramButtonScope,
    action: SocialAction,
    token: string,
    check: (verifyKeyboard: boolean) => Promise<void>,
  ) {
    const result = await this.runEffect(
      "button:" + scope.botSubjectId + ":" + action.id,
      scope.senderId,
      token,
      false,
      async () => {
        await check(
          !(await this.agent.appliedTelegramButton(scope, action.id)),
        );
        const { social, rbac } = this.agent.modules;
        const [chat, bot, recipient, author] = await Promise.all([
          social.chat.findById({ id: scope.chatId }),
          social.profile.findById({ id: scope.botProfileId }),
          rbac.subject.findById({ id: scope.botSubjectId }),
          social.profile.findById({ id: scope.profileId }),
        ]);
        if (!chat || !bot || !recipient || !author)
          throw new Error(
            "Not Found error. This Telegram button is unavailable",
          );
        await this.agent.agentSocialModuleProfileHandler(
          {
            socialModuleAction: action,
            socialModuleChat: chat,
            socialModuleThreadId: scope.threadId,
            shouldReplySocialModuleProfile: bot,
            messageFromSocialModuleProfile: author,
          },
          recipient,
        );
      },
    );
    if (result?.state === "queued")
      throw new Error("Unavailable error. Telegram button is in progress");
  }

  private async runEffect(
    key: string,
    senderId: string,
    token: string | undefined,
    requiresStarted: boolean,
    effect: () => Promise<unknown>,
  ) {
    const channel = await this.channel(!requiresStarted);
    if (!channel) return;
    const queue = this.agent.modules.broadcast.channel.queue;
    const [previous] = await queue.states(channel.id, [key]);
    if (previous?.finishedAt || (requiresStarted && !previous?.receipt)) return;
    await queue.publish({
      channelId: channel.id,
      key,
      payload: "{}",
      announce: false,
    });
    const leaseSeconds = 120;
    const [owner] = await queue.reserve({
      channelId: channel.id,
      concurrency: 32,
      leaseSeconds,
      schedule: {
        keys: [key],
        select: (rows, now) =>
          rows.flatMap((row) =>
            !row.finishedAt && (!row.leaseUntil || row.leaseUntil <= now)
              ? [{ key, previous: row.receipt }]
              : [],
          ),
      },
    });
    if (!owner) return { state: "queued" as const };
    if (!(await queue.start(owner))) return { state: "queued" as const };
    const heartbeat = setInterval(() => {
      void queue.renew(owner, leaseSeconds).catch(() => {});
    }, 30_000);
    heartbeat.unref?.();
    try {
      if (owner.payload !== "completed") {
        const active = { key, index: 0, senderId, senderToken: token };
        try {
          await context.run(active, effect);
        } finally {
          active.senderToken = undefined;
        }
        if (!(await queue.checkpoint(owner, "completed")))
          throw new Error("Unavailable error. Telegram command lease expired");
      }
      if (!(await queue.acknowledge(owner)))
        throw new Error("Unavailable error. Telegram command lease expired");
    } catch (error) {
      await queue.renew(owner, 1);
      throw error;
    } finally {
      clearInterval(heartbeat);
    }
    return;
  }
}
