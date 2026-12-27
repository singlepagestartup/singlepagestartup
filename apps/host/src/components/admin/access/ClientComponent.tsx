"use client";
import { Component as RbacModuleSubject } from "@sps/rbac/models/subject/frontend/component";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/client";
import { toast } from "sonner";
import { useCallback, type ReactNode } from "react";
import {
  PublicReadPermissionProvider,
  isCurrentSubject,
} from "@sps/shared-frontend-client-api";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const permission = {
    route: "/api/rbac/roles",
    method: "GET",
    type: "HTTP" as const,
  };
  return (
    <RbacModuleSubject
      language={props.language}
      isServer={false}
      variant="authentication-is-authorized-wrapper-default"
      fallback={null}
      skeleton={null}
      apiProps={{
        params: { permission },
        mute: true,
        reactQueryOptions: {
          enabled: () => isCurrentSubject(props.subjectId),
          queryKey: [
            `${route}/authentication/is-authorized`,
            props.subjectId,
            permission,
          ],
          retry: false,
        },
      }}
    >
      {props.children}
    </RbacModuleSubject>
  );
}

export function PublicReadPermission({
  language,
  children,
}: {
  language: string;
  children: ReactNode;
}) {
  const { mutateAsync } = rbacModuleSubjectApi.createPublicReadPermission();
  const grantPublicRead = useCallback(
    async function grant(record: { route: string; id: string }) {
      try {
        await mutateAsync(record);
      } catch {
        // The first request committed. Retrying must never insert another row.
        toast.error(
          language === "ru"
            ? "Запись создана, но открыть доступ не удалось"
            : "Record saved, but public access could not be granted",
          {
            description: record.route + "/" + record.id,
            duration: Infinity,
            action: {
              label: language === "ru" ? "Повторить" : "Retry",
              onClick: () => void grant(record),
            },
          },
        );
      }
    },
    [language, mutateAsync],
  );
  return (
    <PublicReadPermissionProvider value={grantPublicRead}>
      {children}
    </PublicReadPermissionProvider>
  );
}
