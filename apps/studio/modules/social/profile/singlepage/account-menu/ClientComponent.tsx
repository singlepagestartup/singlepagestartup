"use client";
import type { IComponentProps, IAccountMenuProps } from "./interface";
export type { IAccountMenuProps } from "./interface";

import { Component as SharedIcon } from "../../../../shared/icon";

import type IconGlyphs from "../../../../shared/icon/singlepage/phosphor/icons.json";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useState } from "react";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

export function Component({
  variant = "account-menu",
  data = studioAccount.profile,
  email = studioAccount.email,
  profileHref,
  onOpenProfile,
  workspaceLinks = [],
  language = "ru",
  onNavigate,
  onSignOut,
}: IComponentProps = {}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => setAvatarFailed(false), [data.avatar]);
  const identity = (
    <span className="grid min-w-0 flex-1 gap-1">
      <span className="truncate text-sm font-semibold">{data.title}</span>
      {email && (
        <span className="break-all text-xs text-muted-foreground">{email}</span>
      )}
      {(profileHref || onOpenProfile) && (
        <span className="mt-1 flex items-center gap-1 text-xs font-medium">
          {language === "en" ? "Public profile" : "Публичный профиль"}
          <Icon name="arrow-up-right" className="size-3.5" />
        </span>
      )}
    </span>
  );
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`${data.title}, ${language === "en" ? "Account menu" : "меню аккаунта"}`}
          data-ds-block="social.profile.account-menu"
          data-profile-id={data.id}
          onClick={onNavigate}
          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-muted active:bg-border focus-visible:bg-muted data-[state=open]:bg-muted ${kit.focus}`}
          data-module="social"
          data-model="profile"
          data-id={data.id}
          data-variant={variant}
        >
          <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted">
            {data.avatar && !avatarFailed ? (
              <img
                src={data.avatar}
                alt=""
                className="size-full object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <Icon name="user-circle" className="size-6" />
            )}
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-32 truncate text-sm font-semibold">
              {data.title}
            </span>
          </span>
          <Icon
            name="caret-down"
            className="hidden size-4 text-muted-foreground sm:block"
          />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[110] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto w-64 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-card p-2 font-default text-foreground shadow-lg"
          data-module="social"
          data-model="profile"
          data-variant={variant}
        >
          {onOpenProfile ? (
            <DropdownMenu.Item
              className={menuItemClassName}
              onSelect={onOpenProfile}
            >
              {identity}
            </DropdownMenu.Item>
          ) : profileHref ? (
            <DropdownMenu.Item asChild>
              <a href={profileHref} target="_top" className={menuItemClassName}>
                {identity}
              </a>
            </DropdownMenu.Item>
          ) : (
            <DropdownMenu.Label className="px-3 py-2">
              {identity}
            </DropdownMenu.Label>
          )}
          {workspaceLinks.length > 0 && (
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
          )}
          {workspaceLinks.map(({ href, label, icon }) => (
            <DropdownMenu.Item asChild key={href}>
              <a href={href} target="_top" className={menuItemClassName}>
                <Icon name={icon} />
                {label}
              </a>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild>
            <button
              type="button"
              onClick={onSignOut}
              className={`${menuItemClassName} w-full`}
            >
              <Icon name="sign-out" />
              {language === "en" ? "Sign out" : "Выйти"}
            </button>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const kit = {
  focus: focus,
};
const menuItemClassName =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none active:bg-border data-highlighted:bg-muted data-highlighted:text-foreground [&>svg]:size-4 [&>svg]:text-muted-foreground";
