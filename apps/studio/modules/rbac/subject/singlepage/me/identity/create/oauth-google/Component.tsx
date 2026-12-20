"use client";
import type { IComponentProps, IIdentityCreateProps } from "./interface";
export type { IIdentityCreateProps } from "./interface";

import { useState } from "react";
import { useStudioAccount } from "../../../account/Account";
import { getIdentityProviderMeta } from "../../../../../../shared";
import { Component as ProviderConnect } from "../../../authentication/provider-connect/default";
import { Component as ChangeEmail } from "../../change-email";

export function Component({
  variant = "me-identity-create-oauth-google",
  subjectId,
  connected = false,
  account: login,
  reconnect = false,
  access = "ready",
  passwordIdentityToVerify,
  verifyGoogleEmail,
  onComplete,
}: IComponentProps) {
  const { account } = useStudioAccount();
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [added, setAdded] = useState(false);
  const meta = getIdentityProviderMeta("oauth_google");
  const Glyph = meta.icon;
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={subjectId ?? account.subject?.id}
      data-variant={variant}
      data-subject-id={subjectId ?? account.subject?.id}
      data-provider="oauth_google"
    >
      <button
        type="button"
        disabled={connected || added}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left text-sm hover:bg-muted focus-visible:outline-2 disabled:cursor-default disabled:text-muted-foreground"
      >
        <Glyph className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          {reconnect ? "Подключить заново" : meta.title}
        </span>
        {(connected || added) && <span className="text-xs">Подключено</span>}
      </button>
      {open && access === "ready" && passwordIdentityToVerify && !verified ? (
        <div className="mt-4 grid gap-3">
          <p className="text-sm text-muted-foreground">
            Перед подключением Google подтвердите почту своего аккаунта.
          </p>
          <ChangeEmail
            mode="verify"
            subjectId={subjectId}
            identity={passwordIdentityToVerify}
            onVerified={() => setVerified(true)}
          />
        </div>
      ) : (
        open && (
          <ProviderConnect
            provider="oauth_google"
            account={login ?? passwordIdentityToVerify?.email ?? account.email}
            access={access}
            verifyGoogleEmail={verifyGoogleEmail}
            onCancel={() => setOpen(false)}
            onComplete={(value) => {
              onComplete(value);
              setAdded(true);
              setOpen(false);
            }}
          />
        )
      )}
      {added && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          Google подключён к вашему аккаунту.
        </p>
      )}
    </div>
  );
}
