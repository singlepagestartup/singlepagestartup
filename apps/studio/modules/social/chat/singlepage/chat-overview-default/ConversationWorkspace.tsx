"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ChatWorkspace,
  ChatWorkspaceNavigation,
  ChatThreadPanel,
} from "@sps/ui-adapter/chat-workspace";
import {
  ArrowLeft,
  MessagesSquare,
  Plus,
  Settings2,
  Bot,
  UserRound,
} from "lucide-react";
import type { IComponentProps } from "./interface";

type Thread = NonNullable<IComponentProps["conversation"]>["thread"];
interface Props {
  language: "ru" | "en";
  title: string;
  description?: string;
  threads: Thread[];
  current: Thread;
  primary: string;
  select: (id: string) => void;
  create: (name: string) => void;
  messages: ReactNode;
  composer: ReactNode;
  participants: NonNullable<IComponentProps["conversation"]>["participants"];
}
export function ConversationWorkspace({
  language,
  title,
  description,
  threads,
  current,
  primary,
  select,
  create,
  messages,
  composer,
  participants,
}: Props) {
  const en = language === "en";
  const [list, setList] = useState(false);
  const [context, setContext] = useState(false);
  const [search, filter] = useState("");
  const [name, edit] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const id = useId();
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWide(entry.contentRect.width >= 610),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const label = en ? "Discussions" : "Обсуждения";
  const add = en ? "New discussion" : "Новое обсуждение";
  const caption = (t: Thread) =>
    t.id === primary
      ? en
        ? "Main conversation"
        : "Основная переписка"
      : t.title;
  function open(threadId: string) {
    select(threadId);
    setList(false);
    setContext(false);
  }
  const visible = threads.filter((t) =>
    (caption(t) + " " + t.excerpt)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const sidebar = (
    <ChatWorkspaceNavigation
      label={label}
      title={description || label}
      leading={
        !wide ? (
          <button
            type="button"
            className="grid size-9 place-items-center rounded-lg hover:bg-muted"
            aria-label={en ? "Back to chat" : "Вернуться в чат"}
            onClick={() => setList(false)}
          >
            <ArrowLeft size={18} />
          </button>
        ) : undefined
      }
      actions={
        <button
          type="button"
          className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
          aria-label={en ? "Conversation details" : "Сведения о чате"}
          onClick={() => {
            setList(false);
            setContext(true);
          }}
        >
          <Settings2 size={20} />
        </button>
      }
      search={{
        value: search,
        label: en ? "Search discussions" : "Поиск обсуждений",
        onChange: filter,
      }}
      footer={
        <div className="border-t border-border p-3">
          {name === undefined ? (
            <button
              type="button"
              className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-border px-3 text-start text-sm font-medium hover:bg-muted"
              onClick={() => edit("")}
            >
              <Plus aria-hidden size={16} />
              {add}
            </button>
          ) : (
            <form
              className="grid gap-2 text-sm"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                create(name.trim());
                filter("");
                edit(undefined);
                setList(false);
                setContext(false);
              }}
            >
              <label className="grid gap-1">
                {en ? "Discussion title" : "Название обсуждения"}
                <input
                  autoFocus
                  className="min-h-10 min-w-0 rounded-lg border border-input px-2"
                  maxLength={100}
                  value={name}
                  onChange={(event) => edit(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") edit(undefined);
                  }}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => edit(undefined)}
                  className="min-h-9 flex-1 rounded-lg border border-border px-2"
                >
                  {en ? "Cancel" : "Отмена"}
                </button>
                <button
                  type="submit"
                  className="min-h-9 flex-1 rounded-lg bg-primary px-2 font-semibold text-primary-foreground disabled:opacity-50"
                  disabled={!name.trim()}
                >
                  {en ? "Create" : "Создать"}
                </button>
              </div>
            </form>
          )}
        </div>
      }
    >
      {visible.map((thread) => (
        <button
          type="button"
          key={thread.id}
          data-module="social"
          data-model="thread"
          data-variant="list-default"
          data-id={thread.id}
          className="grid w-full min-w-0 gap-1 rounded-lg p-2 text-start text-xs hover:bg-muted aria-[current=true]:bg-muted"
          aria-current={current.id === thread.id ? "true" : undefined}
          onClick={() => open(thread.id)}
        >
          <span className="flex min-w-0 items-center gap-2">
            <strong className="min-w-0 flex-1 truncate text-sm font-semibold">
              {caption(thread)}
            </strong>
            <span className="text-muted-foreground">
              {thread.date.split(", ").at(-1)}
            </span>
          </span>
          <span className="truncate text-muted-foreground">
            {thread.author && (
              <span className="font-medium text-foreground">
                {thread.author} ·{" "}
              </span>
            )}
            {thread.excerpt || (en ? "No messages yet" : "Сообщений пока нет")}
          </span>
        </button>
      ))}
      {!visible.length && (
        <p className="p-3 text-sm text-muted-foreground">
          {en ? "No discussions found" : "Обсуждения не найдены"}
        </p>
      )}
    </ChatWorkspaceNavigation>
  );
  const heading = current.id === primary ? title : current.title;
  return (
    <div ref={root} className="min-w-0">
      <ChatWorkspace
        siteLayout
        navigationId={id}
        navigation={sidebar}
        className="h-[clamp(32rem,70dvh,48rem)] rounded-none border-0"
        navigationClassName={
          "flex-col overflow-hidden bg-card p-0 text-card-foreground " +
          (wide
            ? "flex w-[32%] min-w-52 max-w-80 border-r border-border lg:flex"
            : list
              ? "flex w-full lg:flex"
              : "hidden lg:hidden")
        }
      >
        <div
          className={
            list && !wide
              ? "hidden"
              : "flex min-h-0 min-w-0 flex-1 flex-col " +
                (context
                  ? "[&>div>div.grid]:grid-cols-1! [&>div>div.grid>div:first-child]:hidden!"
                  : "")
          }
        >
          <ChatThreadPanel
            title={heading}
            language={language}
            threadId={current.id}
            navigation={
              <>
                {!wide && (
                  <button
                    type="button"
                    aria-label={label}
                    aria-controls={id}
                    aria-expanded={list}
                    onClick={() => setList(true)}
                    className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-muted"
                  >
                    <MessagesSquare size={19} />
                  </button>
                )}
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
                  {title.slice(0, 1)}
                </span>
              </>
            }
            contextOpen={context}
            onContextOpenChange={setContext}
            context={
              <div className="grid gap-3 text-sm [overflow-wrap:anywhere]">
                <h3 className="font-semibold">{title}</h3>
                {description && <p>{description}</p>}
                {participants?.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-xl bg-card p-3"
                  >
                    {p.agent ? <Bot size={18} /> : <UserRound size={18} />}
                    {p.name}
                    {p.active && (
                      <span className="ms-auto text-xs font-medium">
                        {en ? "Responding" : "Отвечает"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            }
            messagesOwnScroll
            messages={messages}
            composer={composer}
          />
        </div>
      </ChatWorkspace>
    </div>
  );
}
