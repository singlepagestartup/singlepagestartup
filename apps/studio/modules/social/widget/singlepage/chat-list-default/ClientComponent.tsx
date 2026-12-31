"use client";

import {
  ChatListActivity,
  ChatWorkspaceNavigation,
} from "@sps/ui-adapter/chat-workspace";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { defaultSocialWidgetChatListDefaultProps } from "./fixtures";
import type {
  IComponentProps,
  SocialWidgetChatListDefaultProps,
} from "./interface";
export type { SocialWidgetChatListDefaultProps } from "./interface";

import { Component as SharedIcon } from "../../../../shared/icon";

import {
  forwardRef,
  type SVGProps,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { twMerge as twMerge } from "tailwind-merge";
import type IconGlyphs from "../../../../shared/icon/singlepage/phosphor/icons.json";
import {
  ChatImagePicker,
  ChatParticipantPicker,
} from "../../../thread/singlepage/list-default/ChatControls";
import {
  createPreviewAttachmentStore,
  type SocialPreviewAttachment,
} from "../chat-overview-default/utils";
import * as Dialog from "@radix-ui/react-dialog";
import { defaultSocialProfiles } from "../../../thread";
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

export function SocialWidgetChatListDefault(props?: IComponentProps) {
  const { chats, onSelectChat, onCreateChat } = {
    ...defaultSocialWidgetChatListDefaultProps,
    ...props,
  };
  const [imageStore] = useState(() => createPreviewAttachmentStore());
  const [localImages, setLocalImages] = useState<
    Record<string, SocialPreviewAttachment>
  >({});
  const [imageFile, setImageFile] = useState<File | null>(null);
  useEffect(() => () => imageStore.dispose(), [imageStore]);
  const chatImages = props?.chatImages ?? localImages;
  const [localChats, setLocalChats] = useState(chats);
  const [selectedId, setSelectedId] = useState(
    chats.find((chat) => chat.active)?.id ?? chats[0]?.id,
  );
  const newChatTrigger = useRef<HTMLButtonElement>(null);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = props?.creating ?? internalOpen;
  const setOpen = props?.onCreatingChange ?? setInternalOpen;
  const ru = props?.language === "ru";
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [members, setMembers] = useState<string[]>(["alex"]);
  const displayedChats = onSelectChat ? chats : localChats;
  const search = query.trim().toLowerCase();
  const matches = displayedChats.filter((chat) =>
    (
      (chat.name || (ru ? "Чат без названия" : "Untitled chat")) +
      " " +
      chat.description
    )
      .toLowerCase()
      .includes(search),
  );
  const activeId = props?.selectedId ?? selectedId;
  const selectChat = useCallback(
    (id: string) => {
      setSelectedId(id);
      onSelectChat?.(id);
    },
    [onSelectChat],
  );
  function createChat(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !members.length) return;
    const chat = {
      id: crypto.randomUUID(),
      name: name.trim(),
      description,
      memberIds: members,
      unread: 0,
      icon: "general" as const,
    };
    if (onCreateChat) onCreateChat(chat, imageFile);
    else {
      setLocalChats((current) => [...current, chat]);
      if (imageFile) {
        const image = imageStore.add([imageFile])[0];
        setLocalImages((current) => ({ ...current, [chat.id]: image }));
      }
    }
    setQuery("");
    selectChat(chat.id);
    setOpen(false);
    setImageFile(null);
    setName("");
    setDescription("");
    setMembers(["alex"]);
  }
  const rows = (
    <div
      className={
        props?.compact
          ? "grid min-w-0 gap-1"
          : "min-h-0 flex-1 divide-y divide-border overflow-y-auto p-3"
      }
    >
      {!matches.length && (
        <div className="px-2 py-10 text-center text-sm text-muted-foreground">
          <p role="status" className="font-semibold text-foreground">
            {search
              ? ru
                ? "Чаты не найдены"
                : "No matching chats"
              : ru
                ? "Чатов пока нет"
                : "No chats yet"}
          </p>
          {search ? (
            <button
              type="button"
              className={settingsFormStyles.plain + " mt-2 underline"}
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
            >
              {ru ? "Сбросить поиск" : "Clear search"}
            </button>
          ) : (
            <p className="mt-2">
              {ru
                ? "Создайте первый чат и пригласите участников."
                : "Start a new chat and invite people."}
            </p>
          )}
        </div>
      )}
      {matches.map((chat) => (
        <ChatRow
          key={chat.id}
          language={ru ? "ru" : "en"}
          chat={chat}
          image={chatImages[chat.id]}
          compact={props?.compact}
          active={activeId === chat.id}
          onSelect={selectChat}
        />
      ))}
    </div>
  );
  return (
    <div
      className="flex h-full min-h-0 w-full flex-col bg-card"
      data-ds-block="social.widget.chat-list-default"
      data-ds-layer="singlepage"
      data-module="social"
      data-model="widget"
      data-variant={props?.variant ?? "chat-list-default"}
    >
      {props?.compact ? (
        <ChatWorkspaceNavigation
          label={ru ? "Чаты" : "Chats"}
          title={ru ? "Чаты" : "Chats"}
          search={{
            label: ru ? "Поиск чатов" : "Search chats",
            value: query,
            onChange: setQuery,
          }}
          actions={
            <>
              {props.onSettings && (
                <button
                  type="button"
                  className={kit.action}
                  aria-label={ru ? "Настройки чата" : "Chat settings"}
                  onClick={props.onSettings}
                >
                  <Settings aria-hidden />
                </button>
              )}
              <button
                type="button"
                className={kit.action + " border border-border"}
                ref={newChatTrigger}
                aria-label={ru ? "Новый чат" : "New chat"}
                onClick={() => setOpen(true)}
              >
                <Plus aria-hidden />
              </button>
            </>
          }
        >
          {rows}
        </ChatWorkspaceNavigation>
      ) : (
        <>
          {props?.creating !== undefined ? (
            <label className="grid gap-2 p-5 pb-2">
              <span className={kit.label}>
                {ru ? "Поиск чатов" : "Search chats"}
              </span>
              <span className="relative min-w-0">
                <Icon
                  name="magnifying-glass"
                  className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={input}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                  placeholder={ru ? "Название чата" : "Chat name"}
                  className={kit.field + " ps-11"}
                />
              </span>
            </label>
          ) : (
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">Chats</h2>
              <button
                className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-border hover:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground min-h-11"
                type="button"
                onClick={() => setOpen(true)}
                ref={newChatTrigger}
                aria-label="New chat"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          )}
          {rows}
        </>
      )}
      <div ref={setPortal} />
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setImageFile(null);
        }}
      >
        {portal && (
          <Dialog.Portal container={portal}>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <Dialog.Content
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (props?.onDialogClose) props.onDialogClose();
                else newChatTrigger.current?.focus();
              }}
              className="fixed left-1/2 top-1/2 z-[60] max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-card p-5 text-foreground shadow-xl sm:p-8"
            >
              <div className="flex items-center justify-between gap-3">
                <Dialog.Title className="text-2xl font-semibold">
                  {ru ? "Новый чат" : "New chat"}
                </Dialog.Title>
                <Dialog.Close
                  className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-foreground/8 hover:text-foreground active:bg-foreground/15 focus-visible:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-label={ru ? "Закрыть" : "Close new chat"}
                >
                  <X className="h-5 w-5" />
                </Dialog.Close>
              </div>
              <Dialog.Description className={`mt-2 text-sm ${kit.muted}`}>
                {ru
                  ? "Укажите название чата и выберите участников."
                  : "Choose a name and participants."}
              </Dialog.Description>
              <form className="mt-6 grid gap-4" onSubmit={createChat}>
                <ChatImagePicker
                  language={props?.language}
                  file={imageFile}
                  onChange={setImageFile}
                />
                <label className="grid gap-2">
                  <span className={kit.label}>
                    {ru ? "Название чата" : "Chat name"}
                  </span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={kit.field}
                  />
                </label>
                <label className="grid gap-2">
                  <span className={kit.label}>
                    {ru ? "Описание чата" : "Chat description"}
                  </span>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={`${kit.field} min-h-20`}
                  />
                </label>
                <ChatParticipantPicker
                  language={props?.language}
                  profiles={defaultSocialProfiles}
                  selectedIds={members}
                  onChange={setMembers}
                />
                <button
                  className={`${settingsFormStyles.primary} justify-self-start`}
                  disabled={!name.trim() || !members.length}
                >
                  {ru ? "Создать чат" : "Create chat"}
                </button>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </div>
  );
}
const X = createIcon("x");
const Settings = createIcon("gear-six");
const Plus = createIcon("plus");
const Palette = createIcon("palette");
const MessageCircle = createIcon("chat-circle");
const Megaphone = createIcon("megaphone");
const Hash = createIcon("hash");
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const kit = {
  action:
    "grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground " +
    focus,
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base text-foreground outline-none transition motion-reduce:transition-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-card)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60 [&[readonly]]:bg-muted aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
  muted: "text-muted-foreground",
  label: "text-sm font-semibold text-foreground",
  focus: focus,
};

const chatIcons = {
  general: MessageCircle,
  engineering: Settings,
  design: Palette,
  marketing: Megaphone,
  random: Hash,
};
const ChatRow = memo(function ChatRow({
  chat,
  language,
  active,
  compact,
  onSelect,
  image,
}: {
  chat: SocialWidgetChatListDefaultProps["chats"][number];
  language: "ru" | "en";
  active: boolean;
  compact?: boolean;
  image?: SocialPreviewAttachment;
  onSelect: (id: string) => void;
}) {
  const Icon = chatIcons[chat.icon];
  return (
    <button
      data-module="social"
      data-model="chat"
      data-id={chat.id}
      data-variant="chat-list-default"
      aria-pressed={active}
      onClick={() => onSelect(chat.id)}
      className={`flex ${compact ? "py-2.5" : "py-4"} min-h-14 w-full min-w-0 items-center gap-3 px-2 text-left rounded-xl transition-colors motion-reduce:transition-none ${kit.focus} ${active ? (compact ? "bg-muted text-foreground" : "bg-default text-default-foreground active:bg-default") : "text-foreground hover:bg-muted active:bg-foreground/15 focus-visible:bg-muted"}`}
      type="button"
    >
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${active && !compact ? "bg-card/10 text-default-muted-foreground" : "bg-muted text-muted-foreground"}`}
      >
        {image ? (
          <img
            src={image.url}
            alt={`${chat.name} chat image`}
            className="h-full w-full rounded-xl object-cover"
          />
        ) : (
          <Icon className="h-5 w-5" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className="block truncate text-base font-semibold"
          title={chat.name || undefined}
        >
          {chat.name ||
            (language === "ru" ? "Чат без названия" : "Untitled chat")}
        </span>
        {!compact && chat.description && (
          <span className="mt-1 block truncate text-sm text-muted-foreground">
            {chat.description}
          </span>
        )}
      </span>
      <ChatListActivity
        language={language}
        timestamp={chat.timestamp}
        unreadCount={chat.unread}
      />
    </button>
  );
});
