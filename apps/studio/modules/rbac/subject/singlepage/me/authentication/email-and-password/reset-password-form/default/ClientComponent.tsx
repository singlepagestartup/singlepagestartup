"use client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { useState } from "react";
import {
  Button,
  PasswordField,
  Feedback,
} from "../../authentication-form/card/ClientComponent";
import { defaultSubjectResetPasswordFormDefaultProps as defaults } from "./fixtures";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  const {
    language,
    missingLink,
    requestHref,
    title,
    description,
    passwordLabel,
    passwordPlaceholder,
    confirmPasswordLabel,
    confirmPasswordPlaceholder,
    submitLabel,
    backLabel,
    backHref,
    backStoryHref,
  } = { ...defaults, ...props };
  const en = language !== "ru";
  const [value, setValue] = useState("");
  const [again, setAgain] = useState("");
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <section
      data-ds-block="rbac.subject.me-authentication-email-and-password-reset-password-form-default"
      data-ds-layer="singlepage"
      data-module="rbac"
      data-model="subject"
      data-variant={
        props.variant ??
        "me-authentication-email-and-password-reset-password-form-default"
      }
      className="mx-auto grid min-w-0 max-w-lg gap-5 rounded-2xl border border-border bg-card p-5 text-foreground @[640px]:p-6"
    >
      {missingLink ? (
        <>
          <Feedback kind="error">
            {en
              ? "Open the password reset link from your email to continue."
              : "Откройте ссылку для смены пароля из письма."}
          </Feedback>
          <a
            href={
              requestHref ??
              "/rbac/subject/authentication/email-and-password/forgot-password"
            }
            className={`${settingsFormStyles.primary} w-full`}
          >
            {en ? "Request a new link" : "Запросить новую ссылку"}
          </a>
        </>
      ) : saved ? (
        <Feedback>
          {en
            ? "Password updated. You can sign in."
            : "Пароль изменён. Теперь можно войти."}
        </Feedback>
      ) : (
        <>
          <div>
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          </div>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (value !== again) {
                setFailed(true);
                const field =
                  event.currentTarget.elements.namedItem("confirmation");
                if (field instanceof HTMLElement) field.focus();
                return;
              }
              setValue("");
              setAgain("");
              setSaved(true);
            }}
          >
            <PasswordField
              english={en}
              autoComplete="new-password"
              label={passwordLabel}
              required
              minLength={8}
              placeholder={passwordPlaceholder}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setFailed(false);
              }}
            />
            <PasswordField
              name="confirmation"
              english={en}
              autoComplete="new-password"
              label={confirmPasswordLabel}
              required
              minLength={8}
              placeholder={confirmPasswordPlaceholder}
              value={again}
              error={
                failed
                  ? en
                    ? "Passwords do not match."
                    : "Пароли не совпадают."
                  : undefined
              }
              onChange={(event) => {
                setAgain(event.target.value);
                setFailed(false);
              }}
            />
            <Button type="submit">{submitLabel}</Button>
          </form>
        </>
      )}
      <a
        className="mx-auto text-sm font-medium underline underline-offset-4 focus-visible:outline-ring"
        href={backStoryHref ?? backHref}
        target={backStoryHref ? "_top" : undefined}
      >
        {backLabel}
      </a>
    </section>
  );
}
