"use client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import type { IComponentProps, IIdentityChangeProps } from "./interface";
export type { IIdentityChangeProps } from "./interface";

import { useState, useRef } from "react";
import { useStudioAccount } from "../../account/Account";
import type { RbacIdentity } from "../../../../../shared";
import { Component as AccountChange } from "../../authentication/email-and-password/account-change/default";

export function Component({
  variant = "me-identity-change-password",
  subjectId,
  identity,
  onUpdate,
}: IComponentProps) {
  const { account } = useStudioAccount();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={subjectId ?? account.subject?.id}
      data-variant={variant}
      data-subject-id={subjectId ?? account.subject?.id}
      data-identity-id={identity.id}
    >
      <Button
        ref={trigger}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Изменить пароль
      </Button>
      {open && (
        <AccountChange
          kind="password"
          email={identity.email}
          onCancel={close}
          onComplete={(email) => {
            if (email) onUpdate({ ...identity, email });
          }}
        />
      )}
    </div>
  );
}

interface IButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: React.Ref<HTMLButtonElement>;
  appearance?: "secondary" | "plain" | "danger";
}
function Button({
  appearance = "secondary",
  type = "button",
  ...props
}: IButtonProps) {
  return (
    <button {...props} type={type} className={settingsFormStyles[appearance]} />
  );
}
