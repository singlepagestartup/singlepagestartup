"use client";

import type { MouseEvent } from "react";
import {
  AccountProvider,
  type IStudioAccount,
} from "../../rbac/subject/singlepage/me/account/Account";
import { studioAccount } from "../../rbac/subject/singlepage/me/account/fixture";
import { Component as Page, type ILoginPageProps } from "./index";

export interface IAccountPreviewProps {
  loginCopy?: ILoginPageProps["copy"];
  initialHref: string;
  account?: IStudioAccount;
  signedIn?: boolean;
  onNavigate?: (href: string) => void;
}

const routes = {
  "/rbac/subject/authentication/email-and-password":
    "rbac-module-subject-me-authentication-select-method-split",
  "/rbac/subject/authentication/email-and-password/registration":
    "rbac-module-subject-me-authentication-registration-split",
  "/rbac/subject/settings": "rbac-module-subject-me-settings",
  "/reset-password": "rbac-module-subject-me-authentication-reset-password",
  "/framework": "framework",
  "/privacy": "privacy",
  "/terms": "terms",
} as const;

export function AccountPreview({
  loginCopy,
  initialHref,
  account = studioAccount,
  signedIn,
  onNavigate,
}: IAccountPreviewProps) {
  const variant = routes[initialHref as keyof typeof routes];
  if (!variant) {
    return (
      <main>
        <p role="status">Страница недоступна.</p>
      </main>
    );
  }

  function followLink(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as Element).closest("a");
    if (
      !anchor ||
      anchor.hasAttribute("download") ||
      (anchor.target && anchor.target !== "_self") ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const href = anchor.getAttribute("href");
    if (!href || !(href in routes)) return;
    event.preventDefault();
    if (onNavigate) onNavigate(href);
    else
      (window.top ?? window).location.href =
        `/?path=/story/modules-host-models-page-singlepage-${routes[href as keyof typeof routes]}--default`;
  }

  return (
    <AccountProvider
      account={account}
      signedIn={signedIn ?? !initialHref.includes("/authentication/")}
    >
      <div onClick={followLink} data-preview-href={initialHref}>
        {variant ===
        "rbac-module-subject-me-authentication-select-method-split" ? (
          <Page variant={variant} copy={loginCopy} />
        ) : (
          <Page variant={variant} />
        )}
      </div>
    </AccountProvider>
  );
}
