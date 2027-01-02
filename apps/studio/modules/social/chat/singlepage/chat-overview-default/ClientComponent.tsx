"use client";

import { ConversationWorkspace } from "./ConversationWorkspace";
import { ChatThreadPanel } from "@sps/ui-adapter/chat-workspace";
import { MessageSquare } from "lucide-react";
import { OpenAIWorkModelPicker } from "@sps/ui-adapter/openai-work-model-picker";
import {
  type IOpenAIWorkModelSelection,
  providerModelDisplayName,
} from "@sps/shared-utils/provider-models";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import type { IComponentProps } from "./interface";
export type { SocialWidgetChatOverviewDefaultProps } from "./interface";

import { Component as SharedIcon } from "../../../../shared/icon";

import {
  forwardRef,
  type SVGProps,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { twMerge as twMerge } from "tailwind-merge";
import type IconGlyphs from "../../../../shared/icon/singlepage/phosphor/icons.json";
import {
  Component as Message,
  type SocialMessageBubbleDefaultProps,
} from "../../../message/index";
import {
  Component as Thread,
  defaultSocialThreadListDefaultProps,
  defaultSocialProfiles,
} from "../../../thread";
import type { SocialThreadListDefaultProps } from "../../../thread/singlepage/list-default/interface";
import * as Dialog from "@radix-ui/react-dialog";
import {
  createPreviewAttachmentStore,
  type SocialPreviewAttachment,
} from "./utils";
import {
  SocialMessageAttachments,
  type SocialMessageAttachment,
} from "../../../message/singlepage/bubble-default/Attachments";
import type { SocialWidgetChatListDefaultProps } from "../chat-list-default/interface";
interface IModuleIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}
type IconName = keyof typeof IconGlyphs;
function createIcon(name: IconName) {
  const Component = forwardRef<SVGSVGElement, IModuleIconProps>(
    function ModuleGlyph({ className, size = 20, children, ...props }, ref) {
      return (
        <span className="contents">
          <Icon
            name={name}
            className={twMerge("h-5 w-5", className)}
            svgProps={{ ...props, ref, width: size, height: size }}
          />
        </span>
      );
    },
  );
  Component.displayName = `Phosphor(${name})`;
  return Component;
}
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

interface IThreadDraft {
  text: string;
  attachments: SocialPreviewAttachment[];
  model?: IOpenAIWorkModelSelection;
}
const threadLabels: Record<string, string> = {
  "q1-goals": "Планы на квартал",
  "team-lunch": "Встреча в пятницу",
  "office-wifi": "Сеть в офисе",
};
const localMessages: SocialMessageBubbleDefaultProps[] = [
  {
    id: "q1-ru-1",
    author: "Сара Ким",
    role: "Руководитель продукта",
    body: "В четверг обсуждаем планы на квартал. Какие вопросы добавить в повестку?",
    side: "incoming",
    time: "10:14",
  },
  {
    id: "q1-ru-2",
    author: "Вы",
    role: "Вы",
    body: "Предлагаю начать с запуска нового кабинета и отзывов первых клиентов.",
    side: "outgoing",
    time: "10:18",
  },
  {
    id: "q1-ru-3",
    author: "Сара Ким",
    role: "Руководитель продукта",
    body: "Договорились. Соберу отзывы к встрече.",
    side: "incoming",
    time: "10:21",
  },
];

export function SocialWidgetChatOverviewDefault(props: IComponentProps = {}) {
  const [localChat, setLocalChat] = useState<
    SocialWidgetChatListDefaultProps["chats"][number]
  >({
    id: "general",
    name: "General",
    description: "Company-wide announcements and discussions",
    unread: 0,
    icon: "general",
    memberIds: defaultSocialProfiles.slice(0, 5).map((p) => p.id),
  });
  const chat = props.chat ?? localChat;
  const active = props.conversation?.participants?.find(
    (person) => person.active,
  );
  const workspace = Boolean(
    props.conversation && props.embedded && !props.navigation,
  );
  function savedThreads(data: NonNullable<typeof props.conversation>) {
    const records = [{ ...data.thread }];
    for (const message of data.messages) {
      const key = message.discussion?.id ?? data.thread.id;
      let item = records.find((t) => t.id === key);
      if (!item) {
        item = {
          ...data.thread,
          id: key,
          title: message.discussion?.title ?? data.thread.title,
        };
        records.push(item);
      }
      item.author = message.author;
      item.date = message.time;
      item.excerpt = message.body || message.attachments?.[0]?.name || "";
    }
    return records;
  }
  const [threadsByChat, setThreadsByChat] = useState<
    Record<string, SocialThreadListDefaultProps["threads"]>
  >(() =>
    props.conversation
      ? { [chat.id]: savedThreads(props.conversation) }
      : {
          general:
            props.language === "ru"
              ? defaultSocialThreadListDefaultProps.threads.map((thread) => ({
                  ...thread,
                  title: threadLabels[thread.id] ?? thread.title,
                  excerpt: "",
                  date: "",
                }))
              : defaultSocialThreadListDefaultProps.threads,
        },
  );
  const [selectedByChat, setSelectedByChat] = useState<Record<string, string>>({
    ...(props.conversation
      ? { [chat.id]: props.conversation.thread.id }
      : { general: "q1-goals" }),
  });
  const ru = props.language === "ru";
  const threads =
    threadsByChat[chat.id] ??
    (props.embedded
      ? [
          {
            id: "main-" + chat.id,
            title: ru ? "Основная ветка" : "Main thread",
            excerpt: "",
            date: "",
            unread: 0,
          },
        ]
      : []);
  const selectedId = selectedByChat[chat.id] ?? threads[0]?.id;
  const thread = threads.find((t) => t.id === selectedId);
  const settingsTrigger = useRef<HTMLElement | null>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  function openSettings(next: {
    tab: "general" | "threads" | "members";
    threadId?: string;
  }) {
    settingsTrigger.current = document.activeElement as HTMLElement;
    setSettings(next);
  }
  function openPreview(file: SocialMessageAttachment) {
    previewTrigger.current = document.activeElement as HTMLElement;
    setPreview(file);
  }
  const [settings, setSettings] = useState<{
    tab: "general" | "threads" | "members";
    threadId?: string;
  } | null>(null);
  useEffect(() => {
    if (props.settingsOpen) openSettings({ tab: "general" });
  }, [props.settingsOpen]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [preview, setPreview] = useState<SocialMessageAttachment | null>(null);
  const draftKey = JSON.stringify([chat.id, selectedId]);
  const [drafts, setDrafts] = useState<Record<string, IThreadDraft>>({});
  const current = drafts[draftKey] ?? { text: "", attachments: [] };
  const { text: draft, attachments, model } = current;
  function editDraft(changes: Partial<IThreadDraft>) {
    setDrafts((previous) => ({
      ...previous,
      [draftKey]: { ...(previous[draftKey] ?? current), ...changes },
    }));
  }
  const timeline = useRef<HTMLDivElement>(null);
  const [store] = useState(() => createPreviewAttachmentStore());
  const [localChatImage, setLocalChatImage] =
    useState<SocialPreviewAttachment>();
  const chatImage = props.chatImage ?? localChatImage;
  function changeImage(file: File | null) {
    if (props.onChatImageChange) {
      props.onChatImageChange(file);
      return;
    }
    const next = file ? store.add([file])[0] : undefined;
    setLocalChatImage((previous) => {
      if (previous) store.remove(previous.id);
      return next;
    });
  }
  const [sent, setSent] = useState<
    Array<{
      id: string;
      draftKey: string;
      modelName?: string;
      body: string;
      attachments: SocialPreviewAttachment[];
    }>
  >([]);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => store.dispose(), [store]);
  // The attachment store owns both draft and sent files until the view closes.
  useEffect(() => {
    setQuery("");
    setSearchOpen(false);
  }, [draftKey]);
  const selectThread = useCallback(
    (id: string) => {
      setSelectedByChat((current) => ({ ...current, [chat.id]: id }));
      props.onThreadSelect?.();
    },
    [chat.id, props.onThreadSelect],
  );
  function changeChat(next: typeof chat) {
    if (props.onChatChange) props.onChatChange(next);
    else setLocalChat(next);
  }
  function changeThreads(next: typeof threads) {
    setThreadsByChat((current) => ({ ...current, [chat.id]: next }));
    if (!next.some((t) => t.id === selectedId) && next[0])
      selectThread(next[0].id);
  }
  function sendMessage() {
    if (!thread || (!draft.trim() && !attachments.length)) return;
    const body = draft.trim();
    if (props.conversation) {
      props.conversation.onSend(
        body,
        attachments,
        { id: thread.id, title: thread.title },
        active?.agent && model
          ? providerModelDisplayName(model.modelId)
          : undefined,
      );
    } else
      setSent((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          draftKey,
          body,
          attachments,
          modelName: model && providerModelDisplayName(model.modelId),
        },
      ]);
    changeThreads(
      threads.map((t) =>
        t.id === thread.id
          ? {
              ...t,
              excerpt: body || attachments[0]?.name || "",
              author: ru ? "Вы" : "You",
              date: new Date().toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
                timeStyle: "short",
              }),
            }
          : t,
      ),
    );
    editDraft({ text: "", attachments: [] });
    setQuery("");
    requestAnimationFrame(() => {
      if (timeline.current)
        timeline.current.scrollTop = timeline.current.scrollHeight;
    });
  }
  const visibleSent = sent.filter(
    (message) =>
      message.draftKey === draftKey &&
      `${message.body} ${message.attachments.map((f) => f.name).join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const conversation = props.conversation;
  // Reopen sent files after returning to a conversation. Draft URLs are owned by the previous mount.
  const [history] = useState(conversation?.messages);
  const [urls, setUrls] = useState(new Map<string, string>());
  useEffect(() => {
    const previews = new Map<string, string>();
    for (const message of history ?? [])
      for (const file of message.attachments ?? []) {
        if (file.id && file.file)
          previews.set(file.id, URL.createObjectURL(file.file));
      }
    if (!previews.size) return;
    setUrls(previews);
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [history]);
  const messages = conversation
    ? conversation.messages
        .filter(
          (message) =>
            (message.discussion?.id ?? conversation.thread.id) === thread?.id,
        )
        .map((message) => ({
          ...message,
          attachments: message.attachments?.map((a) => ({
            ...a,
            url: (a.id && urls.get(a.id)) || a.url,
          })),
          time: [message.time, message.modelName].filter(Boolean).join(" · "),
        }))
    : thread?.id === "q1-goals"
      ? ru
        ? localMessages
        : initialMessages
      : [];
  const visibleInitial = messages.filter((message) =>
    `${message.author} ${message.body}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const site = Boolean(props.navigation) || workspace;
  const timelinePanel = (
    <div
      ref={timeline}
      role="log"
      aria-label={ru ? "Сообщения" : "Messages"}
      className={
        site
          ? "@container/timeline min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4"
          : "max-h-[640px] min-h-0 flex-1 space-y-6 overflow-y-auto bg-card px-4 py-6 sm:px-7 md:max-h-none"
      }
    >
      {visibleInitial.map((message) => (
        <Message
          key={message.id}
          {...message}
          id={message.id}
          variant="bubble-default"
          display={site ? "workspace" : props.embedded ? "bubble" : "timeline"}
          onPreviewAttachment={openPreview}
        />
      ))}
      {!thread && <p className={kit.muted}>No thread selected.</p>}
      {thread &&
        !visibleInitial.length &&
        !visibleSent.length &&
        (query ? (
          <p className={kit.muted}>
            {ru ? "Сообщения не найдены." : "No matching messages."}
          </p>
        ) : (
          <div className="flex gap-3 p-5" role="status">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquare className="size-4" aria-hidden />
            </span>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">
                {ru ? "Сообщений пока нет" : "No messages yet"}
              </p>
              <p className="text-sm leading-6">
                {ru
                  ? "Отправьте первое сообщение."
                  : "Send the first message to start this thread."}
              </p>
            </div>
          </div>
        ))}
      {visibleSent.map((message) => (
        <Message
          variant="bubble-default"
          key={message.id}
          id={message.id}
          display={site ? "workspace" : props.embedded ? "bubble" : "timeline"}
          author={ru ? "Вы" : "You"}
          role={ru ? "Вы" : "You"}
          body={message.body}
          side="outgoing"
          time={[ru ? "Сейчас" : "Now", message.modelName]
            .filter(Boolean)
            .join(" · ")}
          attachments={message.attachments}
          onPreviewAttachment={openPreview}
          reactions={[]}
        />
      ))}
      {conversation?.timelineFooter}
    </div>
  );
  const composer = (
    <footer className="@container/composer max-h-[75%] min-w-0 shrink-0 overflow-y-auto border-t border-border bg-card p-4">
      <input
        ref={fileInput}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label={ru ? "Выбрать файлы" : "Choose attachments"}
        onChange={(event) => {
          const selected = store.add(Array.from(event.target.files ?? []));
          editDraft({ attachments: [...attachments, ...selected] });
          event.target.value = "";
        }}
      />
      <div className="min-w-0 rounded-2xl border border-border p-3">
        {attachments.length > 0 ? (
          <ul className="mb-3 grid gap-2">
            {attachments.map((file) => (
              <li key={file.id} className="min-w-0">
                <SocialMessageAttachments
                  attachments={[file]}
                  onPreview={openPreview}
                />
                <button
                  aria-label={(ru ? "Удалить " : "Remove ") + file.name}
                  className={`${settingsFormStyles.danger} mt-1`}
                  type="button"
                  onClick={() => {
                    store.remove(file.id);
                    editDraft({
                      attachments: attachments.filter(
                        (item) => item.id !== file.id,
                      ),
                    });
                  }}
                >
                  {ru ? "Удалить" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <textarea
          aria-label={ru ? "Сообщение" : "Message"}
          placeholder={
            site
              ? ru
                ? "Enter — отправить. Shift+Enter — новая строка."
                : "Enter to send. Shift+Enter for a new line."
              : ru
                ? "Напишите сообщение…"
                : "Write a message..."
          }
          value={draft}
          onChange={(event) => editDraft({ text: event.target.value })}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              sendMessage();
            }
          }}
          rows={site ? 4 : props.conversation ? 2 : 4}
          className={twMerge(
            "field-sizing-content min-h-16 max-h-[min(50dvh,480px)] w-full resize-y rounded-lg bg-transparent text-base leading-6 outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            site && "min-h-[min(8rem,50dvh)]",
          )}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            aria-label={ru ? "Прикрепить файлы" : "Attach files"}
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-lg text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground active:bg-border focus-visible:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            onClick={() => fileInput.current?.click()}
            type="button"
          >
            <Paperclip className="size-4" aria-hidden />
            <span
              className={site ? undefined : "hidden @[36rem]/composer:inline"}
            >
              {ru ? "Прикрепить файлы" : "Attach files"}
            </span>
          </button>
          {active && (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full bg-primary" />
              {ru ? "Отвечает" : "Responding"} · {active.name}
            </span>
          )}
          {((!conversation && (!site || chat.modelSelection)) ||
            active?.agent) && (
            <OpenAIWorkModelPicker
              key={draftKey}
              language={ru ? "ru" : "en"}
              autoLabel={
                active?.agent
                  ? ru
                    ? "Модель сотрудника"
                    : "Employee model"
                  : undefined
              }
              modelLabel={
                active?.agent
                  ? ru
                    ? "Модель сотрудника"
                    : "Employee model"
                  : ru
                    ? "Выбрать модель"
                    : "Select model"
              }
              kind="text"
              value={model}
              modelTriggerClassName="min-h-10 max-w-48 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              reasoningTriggerClassName="min-h-10 max-w-32 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              onChange={(choice) => editDraft({ model: choice })}
            />
          )}
          <button
            className={twMerge(
              settingsFormStyles.primary,
              "ms-auto min-h-10 px-3",
            )}
            aria-label={ru ? "Отправить сообщение" : "Send message"}
            onClick={sendMessage}
            disabled={!thread || (!draft.trim() && attachments.length === 0)}
            type="button"
          >
            <Send className="size-4" aria-hidden />
            <span
              className={site ? undefined : "hidden @[25rem]/composer:inline"}
            >
              {ru ? "Отправить" : "Send message"}
            </span>
          </button>
        </div>
      </div>
      {!site && (
        <p className="mt-2 text-xs text-muted-foreground">
          {ru
            ? "Переписка и файлы исчезнут после перезагрузки страницы."
            : "Local preview. Chats, messages and selected files clear on reload."}
        </p>
      )}
    </footer>
  );
  return (
    <section
      className={
        props.embedded
          ? "flex min-h-0 min-w-0 flex-1 flex-col"
          : "w-full bg-muted p-4 sm:p-6"
      }
      data-ds-block="social.chat.chat-overview-default"
      data-ds-imports="social.thread.list-default social.message.bubble-default"
      data-ds-layer="singlepage"
      data-module="social"
      data-model="chat"
      data-id={chat.id}
      data-variant={props.variant ?? "chat-overview-default"}
    >
      <div className={site ? "flex min-h-0 flex-1 flex-col" : "contents"}>
        <div
          data-module="social"
          data-model="thread"
          data-id={thread?.id}
          data-variant="chat-overview-default"
          className={
            workspace
              ? "min-h-0 min-w-0"
              : site
                ? "flex min-h-0 flex-1 flex-col"
                : props.embedded
                  ? "grid h-[min(42rem,80dvh)] min-h-[32rem] w-full"
                  : "grid w-full overflow-hidden rounded-3xl border border-border bg-card md:h-[calc(100vh-10rem)] md:min-h-[760px] lg:grid-cols-[280px_minmax(0,1fr)]"
          }
        >
          {!props.embedded && (
            <Thread
              variant="list-default"
              chatImage={chatImage}
              title={chat.name}
              description={`${chat.memberIds?.length ?? 5} member${(chat.memberIds?.length ?? 5) === 1 ? "" : "s"} · ${threads.length} thread${threads.length === 1 ? "" : "s"}`}
              threads={threads}
              selectedId={selectedId}
              onSelectThread={selectThread}
              onOpenSettings={() => openSettings({ tab: "general" })}
            />
          )}
          {workspace && props.conversation && thread ? (
            <ConversationWorkspace
              language={ru ? "ru" : "en"}
              title={chat.name}
              description={chat.description}
              participants={props.conversation.participants}
              threads={threads}
              primary={props.conversation.thread.id}
              current={thread}
              select={selectThread}
              create={(name) => {
                const id = crypto.randomUUID();
                changeThreads([
                  ...threads,
                  { id, title: name, date: "", excerpt: "", unread: 0 },
                ]);
                selectThread(id);
              }}
              messages={timelinePanel}
              composer={composer}
            />
          ) : site ? (
            <ChatThreadPanel
              language={props.language}
              navigation={props.navigation}
              title={chat.name || (ru ? "Без названия" : "Untitled")}
              titleContent={
                threads.length > 1 ? (
                  <label className="flex min-w-0 items-center gap-2">
                    <span className="truncate">
                      {chat.name || (ru ? "Без названия" : "Untitled")}
                    </span>
                    <select
                      aria-label={ru ? "Ветка" : "Thread"}
                      className="min-w-0 max-w-48 rounded-lg border border-border bg-card p-2 text-sm"
                      value={selectedId}
                      onChange={(event) => selectThread(event.target.value)}
                    >
                      {threads.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : undefined
              }
              threadId={thread?.id}
              messagesOwnScroll
              messages={timelinePanel}
              composer={composer}
            />
          ) : (
            <div className="flex min-h-0 min-w-0 flex-col">
              <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
                <div className="min-w-0 basis-36 flex-1 [overflow-wrap:anywhere]">
                  <h2 className="text-lg font-semibold text-foreground">
                    {props.embedded
                      ? chat.name
                      : (thread?.title ?? "Choose a thread")}
                  </h2>
                  {props.embedded && threads.length > 1 ? (
                    <label className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      {ru ? "Ветка" : "Thread"}
                      <select
                        className="min-h-12 max-w-full rounded-xl border border-input bg-card px-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
                        value={selectedId}
                        onChange={(event) => selectThread(event.target.value)}
                      >
                        {threads.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {props.embedded
                        ? chat.description
                        : thread
                          ? thread.description || "Messages in this thread"
                          : "Create a thread in Chat settings to start a conversation."}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {conversation?.actions}
                  {[
                    {
                      Icon: Search,
                      label: "Search messages",
                      name: "Поиск сообщений",
                    },
                    { Icon: Users, label: "Thread members", name: "Участники" },
                    {
                      Icon: Settings,
                      label: "Thread settings",
                      name: "Настройки чата",
                    },
                  ]
                    .filter(
                      (item) =>
                        !conversation || item.label === "Search messages",
                    )
                    .map(({ Icon, label, name }) => (
                      <button
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-border focus-visible:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground min-h-11"
                        key={label}
                        onClick={() =>
                          label === "Search messages"
                            ? setSearchOpen((current) => !current)
                            : openSettings({
                                tab:
                                  label === "Thread members"
                                    ? "members"
                                    : props.embedded
                                      ? "general"
                                      : "threads",
                                threadId:
                                  label === "Thread settings" && !props.embedded
                                    ? thread?.id
                                    : undefined,
                              })
                        }
                        aria-expanded={
                          label === "Search messages" ? searchOpen : undefined
                        }
                        aria-label={ru ? name : label}
                        type="button"
                      >
                        <Icon className="h-5 w-5" />
                      </button>
                    ))}
                </div>
              </header>
              {searchOpen && (
                <label className="grid gap-2 border-b border-border p-4">
                  <span className={kit.label}>
                    {ru ? "Поиск сообщений" : "Search messages"}
                  </span>
                  <input
                    className={kit.field}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      ru ? "Текст сообщения" : "Search this thread..."
                    }
                  />
                </label>
              )}
              {timelinePanel}
              {composer}
            </div>
          )}
        </div>
      </div>
      {settings && (
        <Thread
          variant="chat-settings"
          profiles={defaultSocialProfiles}
          open
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            settingsTrigger.current?.focus();
          }}
          onOpenChange={(open) => {
            if (!open) {
              setSettings(null);
              props.onSettingsClose?.();
            }
          }}
          image={chatImage}
          onImageChange={changeImage}
          title={chat.name}
          description={chat.description}
          threads={threads}
          memberIds={
            chat.memberIds ?? defaultSocialProfiles.slice(0, 5).map((p) => p.id)
          }
          initialTab={settings.tab}
          initialThreadId={settings.threadId}
          onChatChange={(name, description) =>
            changeChat({ ...chat, name, description })
          }
          onThreadsChange={changeThreads}
          onMembersChange={(memberIds) => changeChat({ ...chat, memberIds })}
        />
      )}
      <div ref={setPortal} />
      <Dialog.Root
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        {portal && (
          <Dialog.Portal container={portal}>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
            <Dialog.Content
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                previewTrigger.current?.focus();
              }}
              className="fixed left-1/2 top-1/2 z-[60] max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-card p-5 text-foreground shadow-xl"
            >
              <div className="flex items-center justify-between gap-3">
                <Dialog.Title className="min-w-0 break-all text-lg font-semibold">
                  {preview?.name}
                </Dialog.Title>
                <Dialog.Close
                  className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-foreground/8 hover:text-foreground active:bg-foreground/15 focus-visible:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-label={ru ? "Закрыть просмотр" : "Close image preview"}
                >
                  <X className="h-5 w-5" />
                </Dialog.Close>
              </div>
              <Dialog.Description className={`mt-2 text-sm ${kit.muted}`}>
                {ru ? "Изображение" : "Attached image"} · {preview?.size}
              </Dialog.Description>
              {preview?.url && (
                <>
                  <img
                    src={preview.url}
                    alt={preview.name}
                    className="mt-4 max-h-[65vh] w-full rounded-xl object-contain"
                  />
                  <a
                    href={preview.url}
                    download={preview.name}
                    className={`${settingsFormStyles.secondary} mt-4`}
                  >
                    {ru ? "Скачать изображение" : "Download image"}
                  </a>
                </>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </section>
  );
}
const X = createIcon("x");
const Users = createIcon("users");
const Settings = createIcon("gear-six");
const Send = createIcon("paper-plane-tilt");
const Search = createIcon("magnifying-glass");
const Paperclip = createIcon("paperclip");
const kit = {
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base text-foreground outline-none transition motion-reduce:transition-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-card)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60 [&[readonly]]:bg-muted aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
  muted: "text-muted-foreground",
  label: "text-sm font-semibold text-foreground",
};
const initialMessages: SocialMessageBubbleDefaultProps[] = [
  {
    id: "q1-en-1",
    author: "Marcus Webb",
    body: "Quick update: fixed 2 of the 3 slow queries. Dashboard load time went from 3.2s to 1.1s. The third one needs a schema change - will discuss Thursday.",
    role: "Lead Engineer",
    side: "incoming",
    time: "Jan 17, 09:00",
    attachments: [],
    reactions: ["flash 3"],
  },
  {
    id: "q1-en-2",
    author: "James Carter",
    body: "Incredible improvement, Marcus! That's going to make a big difference for the launch. Let's make sure we have benchmarks documented.",
    role: "CTO",
    side: "incoming",
    time: "Jan 17, 09:30",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-3",
    author: "David Lin",
    body: "Just got confirmation from TechCrunch - they're interested in covering our launch! Need a press kit by Feb 1. Sarah, can you help with the product narrative?",
    role: "Marketing Lead",
    side: "incoming",
    time: "Jan 17, 10:00",
    attachments: [],
    reactions: ["fire 4"],
  },
  {
    id: "q1-en-4",
    author: "Sarah Kim",
    body: "Absolutely! I'll draft the product story this weekend. We should highlight the performance improvements too - '3x faster dashboard' is a great headline.",
    role: "Head of Product",
    side: "incoming",
    time: "Jan 17, 10:15",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-5",
    author: "Elena Torres",
    body: "I can create visual assets for the press kit - before/after screenshots, product shots, and a short animation of the new onboarding flow.",
    role: "Designer",
    side: "incoming",
    time: "Jan 17, 10:30",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-6",
    author: "James Carter",
    body: "This is coming together beautifully. Thursday's sync agenda:\n1. OKR review (Sarah)\n2. Eng timeline & schema discussion (Marcus)\n3. Design review (Elena)\n4. Launch checklist (David)\n\nMeeting invite sent!",
    role: "CTO",
    side: "incoming",
    time: "Jan 17, 11:00",
    attachments: [],
    reactions: ["thumbs up 5"],
  },
  {
    id: "q1-en-7",
    author: "Sarah Kim",
    body: "Great summary. One addition: we agreed to add a feedback widget to the new onboarding flow so we can measure satisfaction from day one.",
    role: "Head of Product",
    side: "incoming",
    time: "Jan 18, 19:15",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-8",
    author: "David Lin",
    body: "Press kit draft is live in the shared drive. Please review by Monday - especially the product screenshots, I want to make sure they show the latest UI.",
    role: "Marketing Lead",
    side: "incoming",
    time: "Jan 19, 12:00",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-9",
    author: "Elena Torres",
    body: "Reviewed the press kit - screenshots need updating. I'll swap them with the new onboarding wizard shots today.",
    role: "Designer",
    side: "incoming",
    time: "Jan 19, 13:00",
    attachments: [],
    reactions: [],
  },
  {
    id: "q1-en-10",
    author: "Marcus Webb",
    body: "Schema migration completed successfully! Zero downtime. All 847 test cases passing. We're in great shape for launch.",
    role: "Lead Engineer",
    side: "incoming",
    time: "Jan 20, 11:00",
    attachments: [],
    reactions: ["party 5"],
  },
  {
    id: "q1-en-11",
    author: "James Carter",
    body: "Excellent work this week, everyone. We're on track and ahead of schedule. Let's keep the momentum going!",
    role: "CTO",
    side: "incoming",
    time: "Jan 20, 12:00",
    attachments: [],
    reactions: ["rocket 4"],
  },
  {
    id: "q1-en-12",
    author: "Alex Morgan",
    body: "The updated Q1 goals are ready for review. Please add your comments before Thursday's sync.",
    role: "You",
    side: "outgoing",
    time: "12:10",
    attachments: [],
    reactions: ["check"],
  },
];
