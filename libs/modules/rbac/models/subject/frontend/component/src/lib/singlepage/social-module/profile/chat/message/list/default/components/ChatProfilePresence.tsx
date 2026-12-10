"use client";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { cn } from "@sps/shared-frontend-client-utils";

export interface IChatPresenceScope {
  id: string;
  socialModuleProfileId: string;
  socialModuleChatId: string;
  socialModuleThreadId: string;
}
interface IProps extends IChatPresenceScope {
  participantProfileId: string;
  descriptionId?: string;
  language: string;
}
export function ChatProfilePresence({
  language,
  descriptionId,
  ...scope
}: IProps) {
  const { data: online, isError } =
    api.socialModuleChatFindByIdThreadPresence(scope);
  if (typeof online !== "boolean" || isError) return null;
  const label =
    language === "ru"
      ? online
        ? "В сети"
        : "Не в сети"
      : online
        ? "Online"
        : "Offline";
  return (
    <span
      id={descriptionId}
      data-chat-presence={online ? "online" : "offline"}
      className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          online ? "bg-green-600" : "bg-muted-foreground/50",
        )}
      />
      {label}
    </span>
  );
}
