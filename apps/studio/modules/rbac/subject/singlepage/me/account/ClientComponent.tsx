"use client";
import type { IComponentProps, ISubjectAccountProps } from "./interface";
export type { ISubjectAccountProps } from "./interface";

import { Component as SharedIcon } from "../../../../../shared/icon";

import type IconGlyphs from "../../../../../shared/icon/singlepage/phosphor/icons.json";
import { Component as SocialModuleProfile } from "../../../../../social/profile/index";
import { useStudioAccount } from "./Account";
import { studioAccount } from "./fixture";
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

export function Component({
  variant = "me-account",
  profileHref,
  signedIn,
  user,
  workspaceLinks,
  language = "ru",
  onNavigate,
}: IComponentProps = {}) {
  const session = useStudioAccount();
  const authenticated = signedIn ?? (user ? true : session.signedIn);
  const data = user
    ? {
        id: "current-user",
        title: user.name,
        avatar: user.avatar,
      }
    : (session.account.profile ?? studioAccount.profile);
  if (!authenticated)
    return (
      <a
        data-ds-block="rbac.subject.me-account"
        href="/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method--default"
        target="_top"
        onClick={onNavigate}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2 py-2 text-left text-sm text-foreground no-underline hover:bg-muted ${kit.focus}`}
        data-module="rbac"
        data-model="subject"
        data-variant={variant}
      >
        <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted">
          <Icon name="user-circle" className="size-6" />
        </span>
        <span className="hidden text-sm font-semibold sm:inline">
          {language === "en" ? "Sign in" : "Войти"}
        </span>
        <span className="sr-only sm:hidden">
          {language === "en" ? "Sign in" : "Войти"}
        </span>
      </a>
    );
  return (
    <div
      data-ds-block="rbac.subject.me-account"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
    >
      <SocialModuleProfile
        variant="account-menu"
        data={data}
        email={user?.email ?? session.account.email ?? studioAccount.email}
        language={language}
        profileHref={profileHref}
        onOpenProfile={session.openProfile}
        workspaceLinks={workspaceLinks?.filter(
          (item) => !item.adminOnly || session.account.isAdmin === true,
        )}
        onNavigate={onNavigate}
        onSignOut={session.signOut}
      />
    </div>
  );
}
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const buttonBase =
  "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition motion-reduce:transition-none enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";
const kit = {
  focus: focus,
};
