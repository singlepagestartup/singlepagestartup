"use client";
import type { IComponentProps, IIdentityChangeProps } from "./interface";
export type { IIdentityChangeProps } from "./interface";

import { useId, useState, useRef } from "react";
import { useStudioAccount } from "../../account/Account";
import { Component as AccountChange } from "../../authentication/email-and-password/account-change/default";

export function Component({
  variant = "me-identity-change-email",
  subjectId,
  identity,
  mode,
  onUpdate,
  onVerified,
}: IComponentProps) {
  const { account } = useStudioAccount();
  const [open, setOpen] = useState<"change" | "verify" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const verifyTrigger = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(null);
    (open === "verify" ? verifyTrigger : trigger).current?.focus();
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
      <div className="flex flex-wrap gap-2">
        {mode !== "verify" && (
          <Button
            ref={trigger}
            aria-expanded={open === "change"}
            onClick={() => setOpen(open === "change" ? null : "change")}
          >
            Изменить почту
          </Button>
        )}
        {mode !== "change" && (
          <Button
            ref={verifyTrigger}
            aria-expanded={open === "verify"}
            onClick={() => setOpen(open === "verify" ? null : "verify")}
          >
            Подтвердить текущую почту
          </Button>
        )}
      </div>
      {open === "change" && (
        <AccountChange
          kind="email"
          email={identity.email}
          onCancel={close}
          onComplete={(email) => {
            if (email) onUpdate?.({ ...identity, email });
          }}
        />
      )}
      {open === "verify" && identity.email && (
        <VerifyCurrentEmail
          email={identity.email}
          onCancel={close}
          onVerified={() => onVerified?.(identity)}
        />
      )}
    </div>
  );
}

interface IVerifyCurrentEmailProps {
  email: string;
  onCancel: () => void;
  onVerified: () => void;
}

function VerifyCurrentEmail({
  email,
  onCancel,
  onVerified,
}: IVerifyCurrentEmailProps) {
  const [step, setStep] = useState<"send" | "verify" | "retry" | "verified">(
    "send",
  );
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();

  function send() {
    if (input.current) input.current.value = "";
    setStep("verify");
    input.current?.focus();
  }

  return (
    <div className="mt-4 grid max-w-xl gap-3 rounded-xl border border-border bg-muted p-4 sm:p-5">
      {step === "verified" ? (
        <p role="status" className="break-all text-sm">
          Адрес {email} подтверждён.
        </p>
      ) : (
        <>
          <p className="text-sm leading-6">
            {step === "send" ? "Отправим код на " : "Код отправлен на "}
            <span className="break-all font-semibold">{email}</span>.
          </p>
          {step === "send" ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={send}>Отправить код</Button>
              <Button appearance="plain" onClick={onCancel}>
                Отмена
              </Button>
            </div>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (input.current?.value !== "123456") {
                  setStep("retry");
                  input.current?.focus();
                  return;
                }
                setStep("verified");
                onVerified();
              }}
            >
              <label className="grid gap-2 text-sm font-medium">
                Код подтверждения
                <input
                  autoFocus
                  ref={input}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  readOnly={step === "retry"}
                  aria-invalid={step === "retry" || undefined}
                  aria-describedby={step === "retry" ? errorId : undefined}
                  className="min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base focus-visible:outline-2 aria-invalid:border-destructive"
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Код для предпросмотра: 123456.
              </p>
              {step === "retry" && (
                <p
                  id={errorId}
                  role="alert"
                  className="text-sm text-destructive"
                >
                  Код неверный. Запросите новый код.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={step === "retry"}>
                  Подтвердить адрес
                </Button>
                <Button onClick={send}>Отправить код повторно</Button>
                <Button appearance="plain" onClick={onCancel}>
                  Отмена
                </Button>
              </div>
            </form>
          )}
        </>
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
    <button
      {...props}
      type={type}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2 text-sm font-semibold focus-visible:outline-2 disabled:opacity-50 ${appearance === "secondary" ? "border border-border bg-card" : appearance === "danger" ? "border border-destructive-border bg-destructive-surface text-destructive" : "text-muted-foreground"}`}
    />
  );
}
