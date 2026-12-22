import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { v5 as uuidV5 } from "uuid";
import { z } from "zod";
import { CHAT_BUTTON_ACTION_VARIANT } from "@sps/social/models/action/sdk/model";
import type { IStorefrontResult } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../index";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";

const button = z
  .object({
    kind: z.enum([
      "storefront-dialog",
      "order-recommendation",
      "customer-work",
    ]),
    operationKey: z.uuid(),
    messageId: z.uuid().optional(),
    value: z.string().min(1).max(64),
    channel: z.enum(["web", "telegram"]),
    deliveryKey: z.uuid().optional(),
    language: z.enum(["en", "ru"]).optional(),
    fromThread: z.literal(true).optional(),
  })
  .strict();

export type IChatButton = z.infer<typeof button>;
export interface IPlacedChatButton extends IChatButton {
  chatId: string;
  profileId: string;
  threadId: string;
  storeId: string;
  taskId: string;
}

interface IRequestedScope {
  threadId?: string;
  taskId?: string;
  storeId?: string;
  profileId?: string;
  telegramChatId?: string;
}

const unavailable = () =>
  new Error("Not Found error. This conversation button is unavailable");

export class ChatInput {
  constructor(private readonly subject: Subject) {}

  private async scope(
    subjectId: string,
    input: IChatButton,
    requested: IRequestedScope,
  ): Promise<IPlacedChatButton> {
    const { social } = this.subject.modules;
    const buyer = await this.subject.findById({ id: subjectId });
    if (!buyer || ["hidden", "anonymous", "agent"].includes(buyer.variant))
      throw unavailable();
    let chatId: string;
    let threadId: string;
    if (input.messageId) {
      const [chats, threads, message] = await Promise.all([
        social.chatsToMessages.find(criteria({ messageId: input.messageId })),
        social.threadsToMessages.find(criteria({ messageId: input.messageId })),
        social.message.findById({ id: input.messageId }),
      ]);
      if (
        message?.variant !== "customer-work" ||
        chats.length !== 1 ||
        threads.length !== 1 ||
        chats[0].variant === "hidden" ||
        threads[0].variant === "hidden"
      )
        throw unavailable();
      chatId = chats[0].chatId;
      threadId = threads[0].threadId;
    } else {
      if (
        input.kind !== "customer-work" ||
        input.value !== "handoff" ||
        input.channel !== "web" ||
        !requested.threadId
      )
        throw unavailable();
      threadId = requested.threadId;
      const chats = await social.chatsToThreads.find(criteria({ threadId }));
      if (chats.length !== 1 || chats[0].variant === "hidden")
        throw unavailable();
      chatId = chats[0].chatId;
    }
    if (requested.threadId && requested.threadId !== threadId)
      throw unavailable();
    await this.subject.customerWork.assertChatAccess({
      subjectId,
      chatId,
      threadId,
      edit: false,
    });
    const [link, chat, thread, task, owners, members] = await Promise.all([
      social.chatsToThreads.find(criteria({ chatId, threadId })),
      social.chat.findById({ id: chatId }),
      social.thread.findById({ id: threadId }),
      this.subject.customerWork.taskForThread(subjectId, threadId),
      this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({ subjectId }),
      ),
      social.profilesToChats.find(criteria({ chatId })),
    ]);
    if (
      task.customerId !== subjectId ||
      !link.some((row) => row.variant !== "hidden") ||
      !chat ||
      chat.variant === "hidden" ||
      !thread ||
      thread.variant === "hidden" ||
      (requested.storeId && task.storeId !== requested.storeId) ||
      (requested.taskId && task.id !== requested.taskId)
    )
      throw unavailable();
    const mine = new Set(
      owners
        .filter((row) => ["default", "telegram"].includes(row.variant))
        .map((row) => row.socialModuleProfileId),
    );
    const ids = members
      .filter(
        (row) =>
          ["default", "telegram"].includes(row.variant) &&
          mine.has(row.profileId) &&
          (!requested.profileId || row.profileId === requested.profileId),
      )
      .map((row) => row.profileId);
    if (!ids.length) throw unavailable();
    const candidates = (await social.profile.find(inIds("id", ids))).filter(
      (profile) =>
        !["artificial-intelligence", "agent", "hidden"].includes(
          profile.variant,
        ),
    );
    if (candidates.length !== 1) throw unavailable();
    return {
      ...input,
      chatId,
      threadId,
      profileId: candidates[0].id,
      storeId: task.storeId,
      taskId: task.id,
    };
  }

  private id(subjectId: string, input: IChatButton) {
    if (input.channel === "telegram" && input.kind === "customer-work")
      return input.operationKey;
    return uuidV5(
      `chat-button:${subjectId}:${input.channel}`,
      input.operationKey,
    );
  }

  placement(
    scope: Pick<IPlacedChatButton, "chatId" | "profileId" | "threadId"> &
      Partial<Pick<IPlacedChatButton, "taskId" | "storeId">>,
  ) {
    return createHash("sha256")
      .update(
        JSON.stringify([
          scope.chatId,
          scope.threadId,
          scope.profileId,
          scope.storeId,
          scope.taskId,
        ]),
      )
      .digest("hex");
  }

  async record(
    subjectId: string,
    input: IChatButton,
    requested: IRequestedScope = {},
  ): Promise<IStorefrontResult> {
    const choice = button.parse(input);
    const id = this.id(subjectId, choice);
    const result = await this.subject.repository.withSubjectLock(
      { subjectId },
      async (): Promise<IStorefrontResult | undefined> => {
        const scope = await this.scope(subjectId, choice, requested);
        const { social } = this.subject.modules;
        const previous = await social.action.findById({ id });
        if (previous) {
          if (
            previous.variant !== CHAT_BUTTON_ACTION_VARIANT ||
            (choice.deliveryKey && previous.payload?.senderId !== subjectId) ||
            previous.payload?.placement !== this.placement(scope) ||
            !isDeepStrictEqual(previous.payload?.input, choice)
          )
            throw new Error(
              "Conflict error. This request key belongs to another action",
            );
        } else {
          const label =
            choice.kind === "customer-work"
              ? await this.subject.customerWork.validateButtonAction(
                  subjectId,
                  scope,
                )
              : await this.subject.storefront.validateChatButton(
                  subjectId,
                  scope,
                  requested.telegramChatId,
                );
          await this.persist(id, scope, {
            input: choice,
            label,
            placement: this.placement(scope),
            ...(choice.deliveryKey ? { senderId: subjectId } : {}),
          });
        }
        // A payment provider may call back into the API. Its own checkout claim
        // protects retries and must run after releasing the conversation lock.
        if (choice.kind === "customer-work" && choice.value === "pay")
          return undefined;
        return this.subject.handleChatInput(subjectId, { kind: "action", id });
      },
    );
    return (
      result ?? this.subject.handleChatInput(subjectId, { kind: "action", id })
    );
  }

  async persist(
    id: string,
    scope: { chatId: string; threadId: string; profileId: string },
    payload: Record<string, unknown>,
  ) {
    const { social } = this.subject.modules;
    const action = await social.action.recordChatButton(id, payload);
    await social.chatsToActions.create({
      data: { chatId: scope.chatId, actionId: id },
    });
    await social.threadsToActions.create({
      data: { threadId: scope.threadId, actionId: id },
    });
    await social.profilesToActions.create({
      data: { profileId: scope.profileId, actionId: id },
    });
    return action;
  }

  async handleAction(
    subjectId: string,
    id: string,
  ): Promise<IStorefrontResult> {
    const { social } = this.subject.modules;
    const action = await social.action.findById({ id });
    if (action?.variant !== CHAT_BUTTON_ACTION_VARIANT) return {};
    const [
      [chat, ...extraChats],
      [thread, ...extraThreads],
      [author, ...extraAuthors],
    ] = await Promise.all([
      social.chatsToActions.find(criteria({ actionId: id })),
      social.threadsToActions.find(criteria({ actionId: id })),
      social.profilesToActions.find(criteria({ actionId: id })),
    ]);
    if (
      !chat ||
      !thread ||
      !author ||
      extraChats.length ||
      extraThreads.length ||
      extraAuthors.length ||
      [chat, thread, author].some((link) => link.variant !== "default")
    )
      throw unavailable();
    if (action.payload?.input?.kind === "telegram-control") {
      await this.subject.telegramButtons.handle(subjectId, action, {
        chatId: chat.chatId,
        threadId: thread.threadId,
        profileId: author.profileId,
      });
      return {};
    }
    const choice = button.parse(action.payload?.input);
    if (
      this.id(subjectId, choice) !== id ||
      (choice.deliveryKey && action.payload?.senderId !== subjectId)
    )
      throw unavailable();
    const scope = await this.scope(subjectId, choice, {
      threadId: thread.threadId,
      profileId: author.profileId,
    });
    if (
      chat.chatId !== scope.chatId ||
      action.payload?.placement !== this.placement(scope)
    )
      throw unavailable();
    if (choice.kind === "customer-work") {
      return {
        view: await this.subject.customerWork.handleButtonAction(
          subjectId,
          scope,
        ),
      };
    }
    return this.subject.storefront.handleChatButton(subjectId, scope);
  }
}
