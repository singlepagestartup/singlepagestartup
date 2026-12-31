"use client";

import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import type { IComponentProps } from "./interface";
import { ArrowLeft, MessagesSquare, Plus } from "lucide-react";
import { ChatWorkspace as Workspace } from "@sps/ui-adapter/chat-workspace";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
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
  populated,
  state,
  conversation,
  denied,
}: IChatWorkspaceProps) {
  const en = language === "en";
  const detail = variant === "social-module-chat-id-thread-id";
  const [threadSelected, setThreadSelected] = useState(detail);
  const showConversation = Boolean((detail || conversation) && !empty);
  const title = en ? "Chats" : "Чаты";
  const [creating, setCreating] = useState(false);
  const [showThread, setShowThread] = useState(showConversation);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const compact = showThread;
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [imageStore] = useState(() => createPreviewAttachmentStore());
  const [chatImages, setChatImages] = useState<
    Record<string, SocialPreviewAttachment>
  >({});
  useEffect(() => () => imageStore.dispose(), [imageStore]);
  const [chats, setChats] = useState<
    typeof defaultSocialWidgetChatListDefaultProps.chats
  >(() =>
    empty
      ? []
      : !populated
        ? [
            {
              id: "personal",
              name: "",
              description: "",
              active: true,
              icon: "general" as const,
              unread: 0,
              memberIds: ["alex"],
              timestamp: "2026-10-04T02:24:00",
            },
          ]
        : defaultSocialWidgetChatListDefaultProps.chats.map((chat) => ({
            ...chat,
            name: en ? chat.name : labels[chat.icon][0],
            description: en ? chat.description : labels[chat.icon][1],
            memberIds: ["james", "marcus", "sarah", "david", "elena"],
          })),
  );
  const [selectedId, setSelectedId] = useState(
    showConversation ? (chats.find((chat) => chat.active)?.id ?? "") : "",
  );
  const selectChat = useCallback((id: string) => {
    setSelectedId(id);
    setThreadSelected(false);
    setSettingsOpen(false);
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
        {
          ...chat,
          timestamp: new Date().toISOString(),
          memberIds: chat.memberIds ?? [],
        },
        ...current,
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
  const navigation = (
    <RbacModuleWidget variant="subject-me-social-module-profile-chat-list-default">
      <div
        ref={list}
        data-module="rbac"
        data-model="subject"
        data-id={studioAccount.subject.id}
        data-variant="social-module-profile-chat-list-default"
        className="h-full min-h-0"
      >
        <SocialModuleWidget
          variant="chat-list-default"
          compact={compact}
          language={language}
          creating={creating}
          onCreatingChange={setCreating}
          onSettings={
            compact && !denied ? () => setSettingsOpen(true) : undefined
          }
          onDialogClose={compact ? undefined : () => trigger.current?.focus()}
          chats={chats}
          chatImages={chatImages}
          selectedId={selectedId}
          onSelectChat={selectChat}
          onCreateChat={createChat}
        />
      </div>
    </RbacModuleWidget>
  );
  const backButton = (
    <button
      ref={back}
      type="button"
      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
      onClick={backToList}
      aria-label={en ? "Back to chats" : "К списку чатов"}
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
    </button>
  );
  const panel = (
    <Workspace
      siteLayout
      className="h-auto min-h-0 flex-1"
      navigation={navigation}
      navigationClassName={
        compact
          ? "w-full flex-col overflow-hidden bg-card p-0 text-card-foreground lg:flex lg:w-80 lg:border-r lg:border-border"
          : "flex w-full flex-col overflow-hidden bg-card p-0 text-card-foreground md:w-[max(16rem,30%)] md:border-r md:border-border lg:flex"
      }
    >
      <div
        className={twMerge(
          "min-h-0 min-w-0 flex-1 flex-col",
          compact ? "flex" : "hidden md:flex",
        )}
      >
        {selectedChat ? (
          <RbacModuleWidget variant="subject-me-social-module-profile-chat-overview-default">
            <div
              className="flex h-full min-h-0 flex-col"
              data-module="rbac"
              data-model="subject"
              data-id={studioAccount.subject.id}
              data-variant="social-module-profile-chat-overview-default"
            >
              {denied ? (
                <>
                  {backButton}
                  <div
                    role="alert"
                    className="m-auto p-5 text-sm text-muted-foreground"
                  >
                    {en
                      ? "You no longer have access to this chat."
                      : "Доступ к этой беседе закрыт."}
                  </div>
                </>
              ) : (
                <SocialModuleWidget
                  variant="chat-overview-default"
                  language={language}
                  embedded
                  navigation={backButton}
                  settingsOpen={settingsOpen}
                  onSettingsClose={() => setSettingsOpen(false)}
                  onThreadSelect={() => setThreadSelected(true)}
                  chat={selectedChat}
                  chatImage={chatImages[selectedChat.id]}
                  onChatImageChange={(file) =>
                    changeChatImage(selectedChat.id, file)
                  }
                  onChatChange={updateChat}
                />
              )}
            </div>
          </RbacModuleWidget>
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
                ? "Open a conversation from the list on the left."
                : "Откройте переписку из списка слева."}
            </p>
          </div>
        )}
      </div>
    </Workspace>
  );
  return (
    <WorkspacePage
      variant={variant}
      path={
        showThread && selectedChat
          ? threadSelected
            ? "/social/chats/[social.chats.id]/threads/[social.threads.id]"
            : "/social/chats/[social.chats.id]"
          : "/social/chats"
      }
      title={title}
      language={language}
      state={state}
    >
      <div
        className={twMerge(
          "mx-auto flex h-[calc(100dvh-126px)] w-full min-w-0 max-w-7xl flex-col px-4 py-3 sm:px-6 lg:px-8",
          !compact && "gap-6 py-8",
        )}
      >
        <header
          className={
            compact
              ? "sr-only"
              : "flex min-w-0 flex-wrap items-center justify-between gap-4"
          }
        >
          <h1 className="min-w-0 text-3xl leading-9 font-semibold tracking-tight">
            {title}
          </h1>
          {!compact && (
            <button
              type="button"
              ref={trigger}
              className={twMerge(settingsFormStyles.primary, "w-full")}
              onClick={() => setCreating(true)}
            >
              <Plus className="size-5" aria-hidden="true" />
              {en ? "New chat" : "Новый чат"}
            </button>
          )}
        </header>
        {panel}
      </div>
    </WorkspacePage>
  );
}
