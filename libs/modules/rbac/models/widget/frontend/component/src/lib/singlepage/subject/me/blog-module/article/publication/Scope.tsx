"use client";

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationHref,
  type IPublicationProfile,
  type IPublicationWorkspace,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, type ReactNode } from "react";
import { localizedTitle, publicationText } from "./dictionary";
import { variant as workspaceVariant } from "./workspace/interface";

export interface IPublicationScope {
  subjectId: string;
  profile: IPublicationProfile;
  workspace: IPublicationWorkspace;
  profiles: IPublicationProfile[];
}

interface IScopeProps {
  language: string;
  socialModuleProfileId?: string;
  articleId?: string;
  view?: "workspace" | "new" | "edit";
  renderHeader?: (profile?: IPublicationProfile) => ReactNode;
  children: (scope: IPublicationScope) => ReactNode;
}

// Keep the heading visible before authorization. A creation link needs a resolved profile.
function withHeader(
  props: IScopeProps,
  content: ReactNode,
  profile?: IPublicationProfile,
) {
  return props.renderHeader ? (
    <>
      {props.renderHeader(profile)}
      {content}
    </>
  ) : (
    content
  );
}

export function Scope(props: IScopeProps) {
  const text = publicationText(props.language);
  const localized =
    "/" + encodeURIComponent(props.language) + "/rbac/subject/authentication";
  const fallback = withHeader(
    props,
    <div className={settingsFormStyles.panel}>
      <p className="text-sm">{text.signInMessage}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href={localized + "/select-method"}
          className={settingsFormStyles.primary}
        >
          {text.signIn}
        </Link>
        <Link
          href={localized + "/email-and-password/registration"}
          className={settingsFormStyles.secondary}
        >
          {text.register}
        </Link>
      </div>
    </div>,
  );

  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
      fallback={fallback}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <ProfileReader {...props} key={data.id} subjectId={data.id} />
        ) : (
          fallback
        )
      }
    </Subject>
  );
}

function isAccessError(error: unknown) {
  return (
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}

function ProfileReader(props: IScopeProps & { subjectId: string }) {
  const {
    language,
    socialModuleProfileId,
    articleId,
    subjectId,
    children,
    view,
  } = props;
  const text = publicationText(language);
  const query = subjectApi.publicationWorkspace({
    id: subjectId,
    socialModuleProfileId,
    articleId,
  });
  const denied = isAccessError(query.error);
  const profiles = query.data?.profiles ?? [];
  const profile = profiles.find(({ id }) => id === socialModuleProfileId);
  const canRetry = query.isError && !denied;

  if (query.isPending)
    return withHeader(
      props,
      <p role="status" className="text-sm text-muted-foreground">
        {text.loading}
      </p>,
    );

  if (!query.data || denied) {
    return withHeader(
      props,
      <div role="alert" className={settingsFormStyles.panel}>
        <p>
          {denied
            ? articleId
              ? text.articleUnavailable
              : text.profileUnavailable
            : text.loadError}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {canRetry && (
            <button
              type="button"
              className={settingsFormStyles.secondary}
              onClick={() => void query.refetch()}
            >
              {text.retry}
            </button>
          )}
          {socialModuleProfileId && (
            <Link
              className={settingsFormStyles.secondary}
              href={publicationHref({ language })}
            >
              {text.chooseAnotherProfile}
            </Link>
          )}
        </div>
      </div>,
    );
  }

  if (!socialModuleProfileId && profiles.length === 1 && profiles[0]) {
    return <ProfileReader {...props} socialModuleProfileId={profiles[0].id} />;
  }

  if (!profiles.length || !profile) {
    return withHeader(
      props,
      <div className={settingsFormStyles.panel}>
        {profiles.length ? (
          <>
            {socialModuleProfileId && (
              <p role="alert" className="mb-3 text-sm">
                {text.profileUnavailable}
              </p>
            )}
            <ProfilePicker
              language={language}
              view={view === "edit" ? "workspace" : view}
              profiles={profiles}
            />
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{text.noProfiles}</p>
            <Link
              href={
                "/" + encodeURIComponent(language) + "/rbac/subjects/settings"
              }
              className={settingsFormStyles.secondary + " mt-3"}
            >
              {text.profileSettings}
            </Link>
          </>
        )}
      </div>,
    );
  }

  if (articleId && !query.data.article) {
    return withHeader(
      props,
      <div role="alert" className={settingsFormStyles.panel}>
        <p>{text.articleUnavailable}</p>
        <Link
          className={settingsFormStyles.secondary + " mt-3"}
          href={publicationHref({ language, socialModuleProfileId })}
        >
          {text.myPublications}
        </Link>
      </div>,
    );
  }

  return withHeader(
    props,
    <>
      {canRetry && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 text-sm"
        >
          {text.loadError}
          <button
            type="button"
            className={settingsFormStyles.secondary}
            onClick={() => void query.refetch()}
          >
            {text.retry}
          </button>
        </div>
      )}
      {children({ subjectId, profile, workspace: query.data, profiles })}
    </>,
    profile,
  );
}

interface IProfilePickerProps {
  language: string;
  view?: "workspace" | "new";
  profiles: IPublicationProfile[];
  socialModuleProfileId?: string;
}

export function ProfilePicker({
  language,
  view,
  profiles,
  socialModuleProfileId,
}: IProfilePickerProps) {
  const router = useRouter();
  const text = publicationText(language);
  const fieldId = useId();
  const label = (profile: IPublicationProfile) =>
    localizedTitle(profile.title, language) || profile.id;

  if (profiles.length === 1 && socialModuleProfileId) {
    return null;
  }

  return (
    <div className={settingsFormStyles.label + " max-w-full sm:min-w-48"}>
      <label htmlFor={fieldId}>{text.profiles}</label>
      <Select
        value={socialModuleProfileId ?? ""}
        onValueChange={(selectedId) => {
          router.push(
            publicationHref({
              language,
              socialModuleProfileId: selectedId,
              view,
            }),
          );
        }}
      >
        <SelectTrigger id={fieldId} className={settingsFormStyles.field}>
          <SelectValue placeholder={text.chooseProfile} />
        </SelectTrigger>
        <SelectContent>
          {profiles.map((profile) => (
            <SelectItem
              key={profile.id}
              value={profile.id}
              data-module="social"
              data-model="profile"
              data-id={profile.id}
              data-variant={workspaceVariant}
            >
              {label(profile)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
