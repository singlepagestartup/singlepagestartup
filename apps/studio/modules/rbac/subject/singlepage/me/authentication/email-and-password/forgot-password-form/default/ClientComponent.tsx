"use client";
import { useState } from "react";
import {
  Button,
  TextField,
} from "../../authentication-form/card/ClientComponent";
import { defaultSubjectForgotPasswordFormDefaultProps as defaults } from "./fixtures";
import type { IComponentProps } from "./interface";
export function Component({
  variant = "me-authentication-email-and-password-forgot-password-form-default",
  language = "en",
  title = defaults.title,
  description = defaults.description,
  emailLabel = defaults.emailLabel,
  emailPlaceholder = defaults.emailPlaceholder,
  submitLabel = defaults.submitLabel,
  backLabel = defaults.backLabel,
  backHref = defaults.backHref,
  backStoryHref,
  sent: initial,
  sentTitle = defaults.sentTitle,
  sentDescription = defaults.sentDescription,
  sentEmail = defaults.sentEmail,
  resetHref,
}: IComponentProps = {}) {
  const en = language === "en";
  const [sent, setSent] = useState(initial);
  const [email, setEmail] = useState(initial ? sentEmail : "");
  return (
    <section
      data-ds-block="rbac.subject.me-authentication-email-and-password-forgot-password-form-default"
      data-ds-layer="singlepage"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      className="mx-auto grid min-w-0 max-w-lg gap-5 rounded-2xl border border-border bg-card p-5 text-foreground @[640px]:p-6"
    >
      <div role={sent ? "status" : undefined}>
        <h2 className="text-xl font-semibold">{sent ? sentTitle : title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {sent ? (
            <>
              {sentDescription}{" "}
              <strong className="break-all font-medium text-foreground">
                {email}
              </strong>
              .
            </>
          ) : (
            description
          )}
        </p>
      </div>
      {sent ? (
        <div className="grid gap-3">
          {resetHref && (
            <a
              className="rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground hover:brightness-95"
              href={resetHref}
            >
              {en
                ? "Open sample reset link"
                : "Открыть пример ссылки из письма"}
            </a>
          )}
          <Button variant="secondary" onClick={() => setSent(false)}>
            {en ? "Use another address" : "Указать другой адрес"}
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setSent(true);
          }}
        >
          <TextField
            type="email"
            autoComplete="email"
            required
            label={emailLabel}
            placeholder={emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit">{submitLabel}</Button>
        </form>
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
