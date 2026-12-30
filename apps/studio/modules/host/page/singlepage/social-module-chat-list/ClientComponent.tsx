"use client";

import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import type { IComponentProps } from "./interface";
import { ArrowLeft, MessagesSquare, Plus } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import {
  Component as SocialModuleWidget,
  defaultSocialWidgetChatListDefaultProps,
} from "../../../../social/widget/index";
import {
  createPreviewAttachmentStore,
  type SocialPreviewAttachment,
} from "../../../../social/widget/singlepage/chat-overview-default/utils";
import { useCallback, useEffect, useRef, useState } from "react";

const labels = {
  general: ["Общий чат", "Новости компании и обсуждения"],
  engineering: ["Разработка", "Выпуски и проверка кода"],
  design: ["Дизайн", "Макеты и исследования"],
  marketing: ["Маркетинг", "Кампании и планирование"],
  random: ["Обо всём", "Музыка, встречи и ссылки"],
};

interface IChatWorkspaceProps extends Omit<IComponentProps, "variant"> {
  variant: "social-module-chat-list" | "social-module-chat-id-thread-id";
}

export function ChatWorkspace({
  variant,
  language = "ru",
  empty,
  state,
}: IChatWorkspaceProps) {
  const en = language === "en";
  const detail = variant === "social-module-chat-id-thread-id";
  const title = en ? "Chats" : "Чаты";
  const [creating, setCreating] = useState(false);
  const [showThread, setShowThread] = useState(detail);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [imageStore] = useState(() => createPreviewAttachmentStore());
  const [chatImages, setChatImages] = useState<
    Record<string, SocialPreviewAttachment>
  >({});
  useEffect(() => () => imageStore.dispose(), [imageStore]);
  const [chats, setChats] = useState(() =>
    empty
      ? []
      : defaultSocialWidgetChatListDefaultProps.chats.map((chat) => ({
          ...chat,
          name: en ? chat.name : labels[chat.icon][0],
          description: en ? chat.description : labels[chat.icon][1],
          memberIds: ["james", "marcus", "sarah", "david", "elena"],
        })),
  );
  const [selectedId, setSelectedId] = useState(
    detail ? (chats.find((chat) => chat.active)?.id ?? "") : "",
  );
  const selectChat = useCallback((id: string) => {
    setSelectedId(id);
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, unread: 0 } : chat)),
    );
    setShowThread(true);
    requestAnimationFrame(() => back.current?.focus());
  }, []);
  function backToList() {
    setShowThread(false);
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
        ?.focus(),
    );
  }
  const changeChatImage = useCallback(
    (chatId: string, file: File | null) => {
      const next = file ? imageStore.add([file])[0] : undefined;
      setChatImages((current) => {
        if (current[chatId]) imageStore.remove(current[chatId].id);
        const images = { ...current };
        if (next) images[chatId] = next;
        else delete images[chatId];
        return images;
      });
    },
    [imageStore],
  );
  const createChat = useCallback(
    (
      chat: (typeof defaultSocialWidgetChatListDefaultProps.chats)[number],
      imageFile?: File | null,
    ) => {
      setChats((current) => [
        ...current,
        { ...chat, memberIds: chat.memberIds ?? [] },
      ]);
      if (imageFile) changeChatImage(chat.id, imageFile);
    },
    [changeChatImage],
  );
  const updateChat = useCallback(
    (chat: (typeof defaultSocialWidgetChatListDefaultProps.chats)[number]) =>
      setChats((current) =>
        current.map((item) =>
          item.id === chat.id
            ? { ...chat, memberIds: chat.memberIds ?? [] }
            : item,
        ),
      ),
    [],
  );
  const selectedChat = chats.find((chat) => chat.id === selectedId);
  return (
    <WorkspacePage
      variant={variant}
      path={
        detail
          ? "/social/chats/[social.chats.id]/threads/[social.threads.id]"
          : "/social/chats"
      }
      title={title}
      language={language}
      state={state}
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={title}
        action={
          <button
            type="button"
            ref={trigger}
            className={twMerge(
              settingsFormStyles.primary,
              showThread && "hidden md:inline-flex",
            )}
            onClick={() => setCreating(true)}
          >
            <Plus className="size-5" aria-hidden="true" />
            {en ? "New chat" : "Новый чат"}
          </button>
        }
      >
        <section
          className="grid w-full overflow-hidden rounded-2xl border border-border bg-card md:min-h-[32rem] md:grid-cols-[minmax(16rem,30%)_minmax(0,1fr)]"
          data-ds-imports="social.widget.chat-list-default social.widget.chat-overview-default"
        >
          <div
            className={
              (showThread ? "hidden md:block " : "") +
              "min-w-0 md:border-r md:border-border"
            }
            ref={list}
          >
            <SocialModuleWidget
              variant="chat-list-default"
              language={language}
              creating={creating}
              onCreatingChange={setCreating}
              onDialogClose={() => trigger.current?.focus()}
              chats={chats}
              chatImages={chatImages}
              selectedId={selectedId}
              onSelectChat={selectChat}
              onCreateChat={createChat}
            />
          </div>
          <div
            className={
              (showThread ? "flex " : "hidden md:flex ") + "min-w-0 flex-col"
            }
          >
            {selectedChat ? (
              <>
                <button
                  ref={back}
                  className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl px-5 text-sm font-medium hover:bg-foreground/8 active:bg-foreground/15 focus-visible:bg-foreground/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:hidden"
                  type="button"
                  onClick={backToList}
                >
                  <ArrowLeft
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {en ? "Back to chats" : "К списку чатов"}
                </button>
                <SocialModuleWidget
                  variant="chat-overview-default"
                  language={language}
                  embedded={!detail}
                  chat={selectedChat}
                  chatImage={chatImages[selectedChat.id]}
                  onChatImageChange={(file) =>
                    changeChatImage(selectedChat.id, file)
                  }
                  onChatChange={updateChat}
                />
              </>
            ) : (
              <div className="m-auto grid max-w-sm justify-items-center gap-3 p-5 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-muted">
                  <MessagesSquare
                    aria-hidden="true"
                    className="size-7 text-muted-foreground"
                  />
                </span>
                <h2 className="text-xl font-semibold">
                  {en ? "Select a chat" : "Выберите чат"}
                </h2>
                <p className="text-sm leading-6 text-muted-foreground">
                  {en
                    ? "Open a conversation from the list or start a new one."
                    : "Откройте переписку из списка или создайте новый чат."}
                </p>
              </div>
            )}
          </div>
        </section>
      </WebsiteBuilderModuleWidget>
    </WorkspacePage>
  );
}
