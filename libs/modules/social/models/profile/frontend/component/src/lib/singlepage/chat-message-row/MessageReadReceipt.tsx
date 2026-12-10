"use client";

import { Check, CheckCheck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@sps/shared-ui-shadcn";
import { Component as Profile } from "@sps/social/models/profile/frontend/component";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import { getLocalizedPlainText } from "../plain-text";

interface IMessageReadReceiptProps {
  message: IChatMessage;
  language: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MessageReadReceipt({
  message,
  language,
  open,
  onOpenChange,
}: IMessageReadReceiptProps) {
  const ru = language === "ru";
  const readers = message.readReceipts ?? [];
  const read = Boolean(
    readers.length ||
    message.readerProfileIds?.some(
      (id) => !message.authorProfileIds?.includes(id),
    ),
  );
  const status = read
    ? ru
      ? "Прочитано"
      : "Read"
    : ru
      ? "Отправлено"
      : "Sent";
  const title = ru ? "Кто прочитал" : "Read by";
  const Icon = read ? CheckCheck : Check;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring pointer-fine:min-h-6 pointer-fine:min-w-6"
          title={status}
          aria-label={status + ". " + title}
          onKeyDown={(event) => {
            if (
              event.key === "ContextMenu" ||
              (event.shiftKey && event.key === "F10")
            ) {
              event.preventDefault();
              onOpenChange(true);
            }
          }}
        >
          <Icon className="size-4" aria-hidden="true" />
          <span className="sr-only">{status}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        aria-label={title}
        className="w-64 max-w-[calc(100vw-2rem)] space-y-3 p-3"
      >
        <h3 className="text-sm font-semibold">{title}</h3>
        {readers.length ? (
          <ul className="max-h-64 space-y-2 overflow-y-auto">
            {readers.map(({ profile, readAt }) => {
              const date = new Date(readAt);
              return (
                <li key={profile.id} className="flex items-center gap-2">
                  <Profile
                    isServer={false}
                    variant="chat-profile-avatar"
                    dataSource="props"
                    data={profile}
                    file={profile.avatar}
                    language={language}
                    className="size-8 shrink-0 rounded-full"
                  />
                  <span className="grid min-w-0">
                    <span className="truncate text-sm">
                      {getLocalizedPlainText(profile.title, language) ||
                        (ru ? "Профиль" : "Profile")}
                    </span>
                    <time
                      className="text-xs tabular-nums text-muted-foreground"
                      dateTime={date.toISOString()}
                    >
                      {date.toLocaleString(language, {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </time>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {ru ? "Пока никто не прочитал" : "No one has read this yet"}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
