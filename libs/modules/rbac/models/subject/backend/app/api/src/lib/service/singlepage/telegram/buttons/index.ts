import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { v5 } from "uuid";
import { z } from "zod";
import type { IModel as Action } from "@sps/social/models/action/sdk/model";
import { CHAT_BUTTON_ACTION_VARIANT } from "@sps/social/models/action/sdk/model";
import type { Service as Subject } from "../../index";
import { TelegramMessageDelivery } from "../../../startup/telegram/message-delivery";
import { ownsTelegramAccount } from "../../ecommerce/customer-work/delivery";
import { criteria } from "../../ecommerce/customer-work/utils";

const positive = z.string().regex(/^[1-9]\d{0,15}$/);
const callback = z
  .object({
    callbackId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
    fromId: positive,
    chatId: z.string().regex(/^-[1-9]\d{0,15}$/),
    messageId: positive,
    topicId: positive.optional(),
    value: z.string().min(1).max(64),
  })
  .strict();
const unavailable = () =>
  new Error("Not Found error. This Telegram button is unavailable");
interface IPlacement {
  chatId: string;
  threadId: string;
  profileId: string;
}
export interface ITelegramButtonScope extends IPlacement {
  senderId: string;
  botSubjectId: string;
  botProfileId: string;
  messageId: string;
  value: string;
}
interface IAdapter {
  accepts(scope: ITelegramButtonScope): Promise<boolean>;
  run(
    scope: ITelegramButtonScope,
    action: Action,
    token: string,
    check: (verifyKeyboard: boolean) => Promise<void>,
  ): Promise<void>;
}

export class TelegramButtons {
  private adapter?: IAdapter;
  private readonly request = new AsyncLocalStorage<{
    id: string;
    senderId: string;
    token?: string;
  }>();
  constructor(private readonly subject: Subject) {}
  configure(adapter: IAdapter) {
    this.adapter = adapter;
  }

  private async scope(
    senderId: string,
    placement: IPlacement,
    messageId: string,
    value: string,
  ) {
    const { chatId, threadId, profileId } = placement;
    const state = await this.subject.messageDelivery.scope(messageId);
    if (
      !state?.telegram ||
      state.task ||
      state.support ||
      !state.system ||
      state.message.variant === "customer-work" ||
      state.message.workReplyKey ||
      state.authors.length !== 1 ||
      state.chatId !== chatId ||
      state.threadId !== threadId
    )
      throw unavailable();
    const [botProfileId] = state.authors;
    const bots = [...state.profiles].filter(([, profiles]) =>
      profiles.includes(botProfileId),
    );
    if (
      bots.length !== 1 ||
      bots[0][0] === senderId ||
      botProfileId === profileId
    )
      throw unavailable();
    const { social } = this.subject.modules;
    const [botsInRegistry, owner, profile, owners, members] = await Promise.all(
      [
        social.profile.find(
          criteria({ slug: "telegram-bot", variant: "agent" }),
        ),
        this.subject.findById({ id: bots[0][0] }),
        social.profile.findById({ id: profileId }),
        this.subject.module.subjectsToSocialModuleProfiles.find(
          criteria({ socialModuleProfileId: profileId }),
        ),
        social.profilesToChats.find(criteria({ chatId, profileId })),
      ],
    );
    if (
      !owner ||
      owner.variant === "hidden" ||
      botsInRegistry.length !== 1 ||
      botsInRegistry[0].id !== botProfileId ||
      !profile ||
      !["telegram", "default"].includes(profile.variant) ||
      !members.some((row) => ["telegram", "default"].includes(row.variant))
    )
      throw unavailable();
    const ordinaryOwners = owners.filter((row) =>
      ["telegram", "default"].includes(row.variant),
    );
    if (ordinaryOwners.length !== 1 || ordinaryOwners[0].subjectId !== senderId)
      throw unavailable();
    await this.subject.customerWork.assertChatAccess({
      subjectId: senderId,
      chatId,
      threadId,
      edit: false,
    });
    const selection: ITelegramButtonScope = {
      ...placement,
      senderId,
      botSubjectId: owner.id,
      botProfileId,
      messageId,
      value,
    };
    const keyboard = z
      .object({
        inline_keyboard: z.array(
          z.array(
            z.object({
              text: z.string(),
              callback_data: z.string().optional(),
            }),
          ),
        ),
      })
      .safeParse(state.message.interaction).data;
    const label = keyboard?.inline_keyboard
      .flat()
      .find((button) => button.callback_data === value)?.text;
    return { selection, label };
  }

  async record(
    senderId: string,
    placement: IPlacement,
    raw: unknown,
    token: string,
  ) {
    const input = callback.parse(raw);
    const viewer = await this.subject.me({ token });
    if (
      viewer?.id !== senderId ||
      viewer.variant !== "default" ||
      !this.adapter ||
      !(await ownsTelegramAccount(this.subject, senderId, input.fromId))
    )
      throw unavailable();
    const destination = await new TelegramMessageDelivery(
      this.subject,
    ).destination(placement.chatId, placement.threadId);
    if (
      destination?.account !== input.chatId ||
      destination.topic !== input.topicId
    )
      throw unavailable();
    const receipt =
      await this.subject.modules.notification.notification.findTelegramReplyDelivery(
        { recipient: input.chatId, messageId: input.messageId },
      );
    const origin = receipt?.data?.socialModule;
    if (
      !receipt ||
      receipt.status !== "sent" ||
      receipt.reciever !== input.chatId ||
      (origin?.thread?.sourceSystemId || undefined) !== input.topicId
    )
      throw unavailable();
    const messageId = origin?.placement ? receipt.id : origin?.message?.id;
    if (
      typeof messageId !== "string" ||
      (origin?.placement
        ? origin.placement.chatId !== placement.chatId ||
          origin.placement.threadId !== placement.threadId
        : origin?.chat?.id !== placement.chatId ||
          origin?.thread?.id !== placement.threadId)
    )
      throw unavailable();
    const id = v5("telegram-control:" + input.callbackId, v5.URL);
    const { selection, label } = await this.scope(
      senderId,
      placement,
      messageId,
      input.value,
    );
    const choice = { kind: "telegram-control", messageId, value: input.value };
    const action = await this.subject.repository.withSubjectLock(
      { subjectId: id },
      async () => {
        const existing = await this.subject.modules.social.action.findById({
          id,
        });
        if (existing) {
          if (
            existing.variant !== CHAT_BUTTON_ACTION_VARIANT ||
            !isDeepStrictEqual(existing.payload?.input, choice) ||
            existing.payload?.placement !==
              this.subject.chatInput.placement(placement) ||
            existing.payload?.senderId !== senderId ||
            existing.payload?.botSubjectId !== selection.botSubjectId
          )
            throw new Error(
              "Conflict error. Telegram callback belongs to another action",
            );
          return existing;
        }
        if (!label || !(await this.adapter!.accepts(selection)))
          throw unavailable();
        return this.subject.chatInput.persist(id, placement, {
          input: choice,
          label,
          placement: this.subject.chatInput.placement(placement),
          senderId,
          botSubjectId: selection.botSubjectId,
        });
      },
    );
    const session = { id, senderId, token: token as string | undefined };
    try {
      await this.request.run(session, () =>
        this.subject.handleChatInput(selection.botSubjectId, {
          kind: "action",
          id,
        }),
      );
    } finally {
      session.token = undefined;
    }
    return { ...action, payload: { label: action.payload?.label } };
  }

  async handle(botSubjectId: string, action: Action, placement: IPlacement) {
    const session = this.request.getStore();
    if (
      !session?.token ||
      session.id !== action.id ||
      action.payload?.placement !==
        this.subject.chatInput.placement(placement) ||
      session.senderId !== action.payload?.senderId ||
      botSubjectId !== action.payload?.botSubjectId ||
      !this.adapter
    )
      throw unavailable();
    const { messageId, value } = action.payload.input;
    const { selection } = await this.scope(
      session.senderId,
      placement,
      messageId,
      value,
    );
    if (selection.botSubjectId !== botSubjectId) throw unavailable();
    await this.adapter.run(
      selection,
      action,
      session.token,
      async (verifyKeyboard) => {
        const latest = await this.scope(
          session.senderId,
          placement,
          messageId,
          value,
        );
        if (
          !isDeepStrictEqual(latest.selection, selection) ||
          (verifyKeyboard &&
            (!latest.label || !(await this.adapter!.accepts(selection))))
        )
          throw unavailable();
      },
    );
  }
}
