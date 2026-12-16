"use client";
import type { IComponentProps, ISelectMethodAiChatProps } from "./interface";
export type { ISelectMethodAiChatProps } from "./interface";

import { Component as EmailAndPasswordAuthenticationForm } from "../../email-and-password/authentication-form/ai-chat";
import { Component as OAuthAuthorization } from "../../oauth/authorization/default";
import { useState } from "react";
import { aiChatAccount } from "../../../account/fixture";
import { RecoveryNotice } from "../default/Component";

export function Component({
  variant = "me-authentication-select-method-ai-chat",
  recovery,
  onSuccess,
  ...props
}: IComponentProps = {}) {
  const [recovered, setRecovered] = useState(false);
  const email = recovery?.email ?? aiChatAccount.email;
  function complete(verifiedEmail: string) {
    setRecovered(true);
    onSuccess?.(verifiedEmail);
  }
  return (
    <div
      className="contents"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
    >
      {recovery && <RecoveryNotice recovery={recovery} recovered={recovered} />}
      {!(recovery && recovered) &&
        (recovery?.method === "google" ? (
          <div className="mx-auto w-[calc(100%-2rem)] max-w-xl">
            <OAuthAuthorization
              accountEmail={email}
              onSuccess={() => complete(email)}
            />
          </div>
        ) : (
          <EmailAndPasswordAuthenticationForm
            {...props}
            variant="me-authentication-email-and-password-authentication-form-ai-chat"
            onSuccess={complete}
          />
        ))}
    </div>
  );
}
