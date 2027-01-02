"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IStoreEmployeeTraining } from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Dialog,
  SettingsDialogContent,
  SettingsDialogHeader,
} from "@sps/shared-ui-shadcn";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { useChatProfileEditor } from "../hooks/use-chat-profile-editor";
import { ProfileEditDialog } from "./ProfileEditDialog";

interface IEmployeeProfileEditorProps {
  actorId: string;
  training: IStoreEmployeeTraining;
  language: string;
  onOpenChange: (open: boolean) => void;
}

export function EmployeeProfileEditor({
  actorId,
  training,
  language,
  onOpenChange,
}: IEmployeeProfileEditorProps) {
  const ru = language === "ru";
  const { chatId, actorProfile, profileId } = training;
  const chat = api.socialModuleProfileFindByIdChatFindById({
    id: actorId,
    socialModuleProfileId: actorProfile.id,
    socialModuleChatId: chatId,
    params: { includeParticipants: true },
    reactQueryOptions: { retry: false },
    options: { headers: { "Cache-Control": "no-store" } },
  });
  const editor = useChatProfileEditor({
    subjectId: actorId,
    socialModuleProfileId: actorProfile.id,
    socialModuleChatId: chatId,
    profileId,
  });
  const profile = chat.data?.participants?.find(
    (member) =>
      member.id === profileId && member.variant === "artificial-intelligence",
  );
  if (
    chat.isError ||
    chat.data?.id !== chatId ||
    chat.data.variant !== "store-employee" ||
    !chat.data.participants?.some((member) => member.id === actorProfile.id) ||
    !profile
  ) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <SettingsDialogContent closeLabel={ru ? "Закрыть" : "Close"}>
          <SettingsDialogHeader
            title={ru ? "Редактирование профиля" : "Edit profile"}
          />
          {chat.isPending ? (
            <Skeleton className="h-52 w-full motion-reduce:animate-none" />
          ) : (
            <div role="alert" className="grid justify-items-start gap-3">
              {ru
                ? "Не удалось загрузить профиль сотрудника."
                : "Could not load the employee profile."}
              <Button
                type="button"
                variant="outline"
                disabled={chat.isFetching}
                onClick={() => void chat.refetch()}
              >
                {ru ? "Повторить" : "Retry"}
              </Button>
            </div>
          )}
        </SettingsDialogContent>
      </Dialog>
    );
  }

  return (
    <ProfileEditDialog
      isOpen
      isEmployee
      language={language}
      profile={profile}
      avatar={
        chat.data.participantPresentations?.find(
          (member) => member.id === profileId,
        )?.avatar
      }
      isSaving={editor.isSavingProfile}
      isSavingAvatar={editor.isSavingAvatar}
      onOpenChange={onOpenChange}
      onAvatarSave={editor.saveAvatar}
      onSave={async (values) => {
        if (Object.keys(values).length) await editor.saveProfile(values);
        onOpenChange(false);
      }}
    />
  );
}
