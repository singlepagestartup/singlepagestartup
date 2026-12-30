"use client";

import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { consistencyQueryKey } from "@sps/shared-frontend-client-api";
import { ChatWorkspace, ChatWorkspaceNavigation } from "@sps/ui-adapter";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@sps/shared-ui-shadcn";
import { MessagesSquare, Plus, Search } from "lucide-react";
import { useCallback, useRef, useState } from "react";

export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
  const chatsLabel = ru ? "Чаты" : "Chats";
  const newChat = ru ? "Новый чат" : "New chat";
  const searchLabel = ru ? "Поиск чатов" : "Search chats";
  const createPermission = {
    permission: {
      method: "POST",
      route: `${route}/${props.data.id}/social-module/profiles/${props.socialModuleProfile.id}/chats`,
    },
  };
  const [createOpen, setCreateOpen] = useState(false);
  const { search, onSearch, socialModuleChats: chats } = props;
  const handleChatCreated = useCallback(() => {
    setCreateOpen(false);
    onSearch("");
  }, [onSearch]);

  const input = useRef<HTMLInputElement>(null);
  const actions = (
    <>
      {props.currentChatActions}
      <Subject
        language={props.language}
        isServer={false}
        variant="authentication-is-authorized-wrapper-default"
        skeleton={false}
        apiProps={{
          params: createPermission,
          reactQueryOptions: {
            queryKey: consistencyQueryKey(
              `${route}/authentication/is-authorized`,
              createPermission,
              clientHost,
            ),
            retry: false,
          },
        }}
      >
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant={props.compact ? "outline" : "default"}
              size={props.compact ? "icon" : "default"}
              className={cn(
                "min-h-11 shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2",
                props.compact
                  ? "size-11"
                  : "inline-flex w-auto items-center justify-center gap-2 bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:brightness-95 active:brightness-90",
              )}
              title={newChat}
            >
              <Plus className="size-5" aria-hidden="true" />
              <span className={props.compact ? "sr-only" : undefined}>
                {newChat}
              </span>
            </Button>
          </DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            closeLabel={ru ? "Закрыть форму" : "Close form"}
          >
            <DialogTitle>{newChat}</DialogTitle>
            <Subject
              isServer={false}
              variant="social-module-profile-chat-create"
              data={props.data}
              socialModuleProfile={props.socialModuleProfile}
              language={props.language}
              onCreate={handleChatCreated}
            />
          </DialogContent>
        </Dialog>
      </Subject>
    </>
  );
  const rows = (
    <>
      {chats.length ? (
        <ul
          className={cn(
            "grid min-w-0 grid-cols-[minmax(0,1fr)]",
            props.compact ? "gap-1" : "divide-y divide-border",
          )}
        >
          {chats.map((socialModuleChat) => {
            const isCurrent =
              socialModuleChat.id === props.currentSocialModuleChatId;
            return (
              <li key={socialModuleChat.id} className="min-w-0">
                <Subject
                  isServer={false}
                  variant="social-module-profile-chat-default"
                  data={props.data}
                  socialModuleProfile={props.socialModuleProfile}
                  socialModuleChatId={socialModuleChat.id}
                  currentSocialModuleChatId={props.currentSocialModuleChatId}
                  dataSource="props"
                  socialModuleChat={socialModuleChat}
                  lastMessageAt={socialModuleChat.lastMessageAt}
                  className={
                    props.compact
                      ? undefined
                      : "rounded-none py-4 hover:rounded-xl"
                  }
                  unreadCount={socialModuleChat.unreadCount}
                  language={props.language}
                  onSelectCurrentChat={
                    isCurrent ? props.onSelectCurrentChat : undefined
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="px-3 py-6 text-center text-sm text-muted-foreground">
          <p role="status" className="font-semibold text-foreground">
            {search.trim()
              ? ru
                ? "Чаты не найдены"
                : "No matching chats"
              : ru
                ? "Чатов пока нет"
                : "No chats yet"}
          </p>
          {search.trim() && !props.compact && (
            <button
              type="button"
              className="mt-2 min-h-11 rounded-xl px-4 font-medium underline hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={() => {
                onSearch("");
                input.current?.focus();
              }}
            >
              {ru ? "Сбросить поиск" : "Clear search"}
            </button>
          )}
        </div>
      )}
      {props.pagination}
    </>
  );
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "flex min-h-0 min-w-0 flex-col",
        props.compact ? "h-full" : "h-[100cqh] w-full gap-6 py-5",
        props.className,
      )}
    >
      {props.compact ? (
        <ChatWorkspaceNavigation
          label={chatsLabel}
          title={chatsLabel}
          heading="h2"
          search={{ label: searchLabel, value: search, onChange: onSearch }}
          actions={actions}
        >
          {rows}
        </ChatWorkspaceNavigation>
      ) : (
        <>
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-4">
            <h1 className="min-w-0 text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere]">
              {chatsLabel}
            </h1>
            {actions}
          </header>
          <ChatWorkspace
            siteLayout
            className="h-auto min-h-0 flex-1"
            navigation={
              <nav
                aria-label={chatsLabel}
                className="flex h-full min-h-0 min-w-0 flex-col"
              >
                <label className="grid gap-2 p-5 pb-2">
                  <span className="text-sm font-semibold">{searchLabel}</span>
                  <span className="relative min-w-0">
                    <Search
                      className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      ref={input}
                      type="search"
                      className="min-h-12 w-full min-w-0 rounded-xl border border-input bg-card py-2 ps-11 pe-4 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
                      placeholder={ru ? "Название чата" : "Chat name"}
                      value={search}
                      onChange={(event) => onSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          onSearch("");
                        }
                      }}
                    />
                  </span>
                </label>
                <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-3">
                  {rows}
                </div>
              </nav>
            }
            navigationClassName="flex w-full flex-col overflow-hidden bg-card p-0 text-card-foreground md:w-[max(16rem,30%)] md:border-r md:border-border lg:flex"
          >
            <div className="hidden min-h-0 min-w-0 flex-1 overflow-y-auto md:flex">
              <div className="m-auto grid max-w-sm justify-items-center gap-3 p-5 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-muted">
                  <MessagesSquare
                    className="size-7 text-muted-foreground"
                    aria-hidden="true"
                  />
                </span>
                <h2 className="text-xl font-semibold">
                  {ru ? "Выберите чат" : "Select a chat"}
                </h2>
                <p className="text-sm leading-6 text-muted-foreground">
                  {ru
                    ? "Откройте переписку из списка слева."
                    : "Open a conversation from the list on the left."}
                </p>
              </div>
            </div>
          </ChatWorkspace>
        </>
      )}
    </div>
  );
}
