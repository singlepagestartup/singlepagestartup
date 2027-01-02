"use client";

import { useState } from "react";
import { KeyRound, Settings, UserPen } from "lucide-react";
import {
  Button,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  SettingsDialogContent,
  SettingsDialogHeader,
} from "@sps/shared-ui-shadcn";
import {
  EmployeeProfileEditor,
  SubjectProviderKey,
} from "@sps/rbac/models/subject/frontend/component";
import type { IStoreEmployeeTraining } from "@sps/rbac/models/subject/sdk/model";

interface IEmployeeSettingsProps {
  actorId: string;
  storeId: string;
  subjectId: string;
  language: string;
  training?: IStoreEmployeeTraining;
  setupChat?: () => Promise<boolean>;
  isOpeningChat: boolean;
}

export function EmployeeSettings({
  actorId,
  storeId,
  subjectId,
  language,
  training,
  setupChat,
  isOpeningChat,
}: IEmployeeSettingsProps) {
  const [dialog, setDialog] = useState<"profile" | "key" | null>(null);
  const ru = language === "ru";
  const label = ru ? "Настройки сотрудника" : "Employee settings";
  const keyLabel = ru ? "API-ключ агента" : "Agent API key";

  function onOpenChange(open: boolean) {
    if (!open) setDialog(null);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={label}
            title={label}
            className="shrink-0"
          >
            <Settings aria-hidden="true" className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(training || setupChat) && (
            <DropdownMenuItem
              disabled={isOpeningChat}
              onSelect={async () => {
                if (training || (await setupChat?.())) setDialog("profile");
              }}
            >
              <UserPen aria-hidden="true" className="size-4" />
              {training
                ? ru
                  ? "Редактировать профиль"
                  : "Edit profile"
                : ru
                  ? "Подключить чат и редактировать профиль"
                  : "Set up chat and edit profile"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setDialog("key")}>
            <KeyRound aria-hidden="true" className="size-4" />
            {keyLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "profile" && training && (
        <EmployeeProfileEditor
          key={training.chatId}
          actorId={actorId}
          training={training}
          language={language}
          onOpenChange={onOpenChange}
        />
      )}
      {dialog === "key" && (
        <Dialog open onOpenChange={onOpenChange}>
          <SettingsDialogContent
            closeLabel={ru ? "Закрыть" : "Close"}
            className="max-w-xl"
          >
            <SettingsDialogHeader
              title={keyLabel}
              description={
                ru
                  ? "Сотрудник использует этот ключ для запросов к провайдеру."
                  : "The employee uses this key for requests to the provider."
              }
            />
            <SubjectProviderKey
              inDialog
              actorId={actorId}
              subjectId={subjectId}
              storeId={storeId}
              language={language}
            />
          </SettingsDialogContent>
        </Dialog>
      )}
    </>
  );
}
