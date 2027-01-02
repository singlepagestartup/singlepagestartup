"use client";

import { useCallback } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { route as rbacSubjectRoute } from "@sps/rbac/models/subject/sdk/model";
import type { TSupportedMcpServerIdentifier } from "@sps/social/models/profile/sdk/model";
import { queryClient } from "@sps/shared-frontend-client-api";

interface IChatProfileEditorProps {
  subjectId: string;
  socialModuleProfileId: string;
  socialModuleChatId: string;
  profileId: string;
}

export interface IChatProfileUpdate {
  title?: Record<string, string | undefined>;
  subtitle?: Record<string, string | undefined>;
  description?: Record<string, string | undefined>;
  allowedMcpServerIds?: TSupportedMcpServerIdentifier[];
}

export function useChatProfileEditor(props: IChatProfileEditorProps) {
  const target = {
    id: props.subjectId,
    socialModuleProfileId: props.socialModuleProfileId,
    socialModuleChatId: props.socialModuleChatId,
    targetSocialModuleProfileId: props.profileId,
  };
  const profileUpdate =
    api.socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate(target);
  const avatarUpdate =
    api.socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate(
      target,
    );

  const refetchChatProfileQueries = useCallback(() => {
    const chatsPath = `${rbacSubjectRoute}/${props.subjectId}/social-module/profiles/${props.socialModuleProfileId}/chats`;
    const chatPath = `${chatsPath}/${props.socialModuleChatId}`;
    void queryClient.invalidateQueries({
      predicate: ({ queryKey: [path] }) =>
        typeof path === "string" &&
        (path === chatsPath ||
          path === chatPath ||
          (path.startsWith(`${chatPath}/threads/`) &&
            path.endsWith("/messages"))),
    });
  }, [props.subjectId, props.socialModuleProfileId, props.socialModuleChatId]);

  const refetchProfileAvatarQueries = useCallback(() => {
    void queryClient.invalidateQueries({
      predicate(query) {
        const queryKey = JSON.stringify(query.queryKey);

        return (
          queryKey.includes(
            "/api/social/profiles-to-file-storage-module-files",
          ) ||
          queryKey.includes("/api/social/profiles/authors") ||
          queryKey.includes("/api/file-storage/files")
        );
      },
    });
  }, []);

  async function saveProfile(data: IChatProfileUpdate) {
    const profile = await profileUpdate.mutateAsync({ ...target, data });
    refetchChatProfileQueries();
    return profile;
  }

  async function saveAvatar(data: { file: File } | { reset: true }) {
    const avatar = await avatarUpdate.mutateAsync({ ...target, data });
    refetchProfileAvatarQueries();
    refetchChatProfileQueries();
    return avatar;
  }

  return {
    saveProfile,
    saveAvatar,
    isSavingProfile: profileUpdate.isPending,
    isSavingAvatar: avatarUpdate.isPending,
  };
}
