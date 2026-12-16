"use client";
import type { IComponentProps, IProviderConnectProps } from "./interface";
export type { IProviderConnectProps } from "./interface";

import { Component as SharedIcon } from "../../../../../../../shared/icon";

import { twMerge as mergeButtonClass } from "tailwind-merge";

import {
  type InputHTMLAttributes,
  useId as useIdPresentation,
  useState as useStatePresentation,
  type ButtonHTMLAttributes as ButtonControlProps,
  useId,
  useRef,
  useState,
} from "react";
import type IconGlyphs from "../../../../../../../shared/icon/singlepage/phosphor/icons.json";
import { getIdentityProviderMeta } from "../../../../../../shared";
interface ITextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}
function PasswordField({
  label,
  hint,
  error,
  id: suppliedId,
  ...props
}: ITextFieldProps) {
  const generatedId = useIdPresentation();
  const id = suppliedId ?? generatedId;
  const [visible, setVisible] = useStatePresentation(false);
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className={`block ${kitPresentation.label}`}>
        {label}
      </label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={`${kitPresentation.field} pr-14`}
        />
        <ButtonPresentation
          variant="plain"
          onClick={() => setVisible(!visible)}
          aria-label={`${visible ? "Скрыть" : "Показать"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute top-0.5 right-1 min-h-11 w-11 px-2"
        >
          <Icon name={visible ? "eye-slash" : "eye"} />
        </ButtonPresentation>
      </div>
      {hint ? (
        <p
          id={`${id}-hint`}
          className={`text-xs leading-relaxed ${kitPresentation.muted}`}
        >
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

export function Component({
  variant = "me-authentication-provider-connect-default",
  provider = "oauth_google",
  account = "",
  access = "ready",
  verifyGoogleEmail = false,
  signInHref = "/rbac/subject/authentication/email-and-password",
  recoveryHref = "/rbac/subject/authentication/email-and-password/forgot-password",
  onComplete,
  onCancel,
}: IComponentProps = {}) {
  const meta = getIdentityProviderMeta(provider);
  const credentials = provider === "email_and_password";
  const google = provider === "oauth_google";
  const wallet = provider === "ethereum_virtual_machine";
  const title = credentials ? "Добавить пароль" : `Подключить ${meta.title}`;
  const [stage, setStage] = useState<
    "account" | "approve" | "verification" | "conflict" | "complete"
  >("account");
  const [value, setValue] = useState(
    account || (credentials || google ? "alex@example.com" : ""),
  );
  const id = useId();

  function complete() {
    if (access === "conflict") {
      setStage("conflict");
      return;
    }
    setStage("complete");
    onComplete?.(value.trim());
  }

  return (
    <section
      className="mt-5 grid min-w-0 gap-4 rounded-xl border border-border bg-muted p-4 sm:p-5"
      aria-labelledby={id}
      data-ds-block="rbac.subject.me-authentication-provider-connect-default"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
    >
      <h4 id={id} className="font-semibold">
        {title}
      </h4>
      {access === "sign-in-required" || stage === "conflict" ? (
        <div className="grid gap-3">
          <p role="status" className="text-sm leading-6">
            {stage === "conflict"
              ? credentials
                ? "Этот адрес уже связан с другим аккаунтом. Войдите в него через Google."
                : "Этот адрес уже используется для входа с паролем. Войдите в существующий аккаунт."
              : credentials
                ? "Снова войдите через связанный аккаунт Google, чтобы добавить пароль."
                : "Снова войдите своим паролем, чтобы подключить Google."}
          </p>
          <p className="text-sm text-muted-foreground">
            После входа вернитесь в настройки, раздел «Способы входа».
          </p>
          <div className="flex flex-wrap gap-2">
            <a className={actionLink} href={signInHref}>
              {credentials ? "Войти через Google" : "Войти с паролем"}
            </a>
            <a className={actionLink} href={recoveryHref}>
              Восстановить доступ
            </a>
            {onCancel && (
              <Button variant="plain" onClick={onCancel}>
                Отмена
              </Button>
            )}
          </div>
        </div>
      ) : stage === "complete" ? (
        <div className="grid gap-3">
          <p role="status" className="text-sm">
            {credentials
              ? "Пароль добавлен. Теперь можно входить через Google или с паролем."
              : `${meta.title} подключён.`}
          </p>
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              Готово
            </Button>
          )}
        </div>
      ) : stage === "verification" ? (
        <EmailVerification
          email={value}
          setPassword={credentials}
          onComplete={complete}
          onCancel={onCancel}
        />
      ) : stage === "approve" ? (
        <div className="grid gap-3">
          <p className="break-all text-sm font-medium">{value}</p>
          <p className="text-sm leading-6 text-muted-foreground">
            {wallet
              ? "Подпишите запрос, чтобы подтвердить владение кошельком."
              : `Подтвердите, что хотите использовать ${meta.title} для входа.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                google && verifyGoogleEmail
                  ? setStage("verification")
                  : complete()
              }
            >
              {wallet ? "Подтвердить подпись" : "Подтвердить подключение"}
            </Button>
            <Button variant="secondary" onClick={() => setStage("account")}>
              Назад
            </Button>
          </div>
        </div>
      ) : credentials || google ? (
        <div className="grid gap-3">
          <p className="text-sm leading-6 text-muted-foreground">
            {credentials
              ? "Отправим код на адрес связанного аккаунта Google."
              : "Выберите в Google аккаунт с адресом, подтверждённым в настройках."}
          </p>
          <p className="break-all text-sm font-medium">{value}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setStage(credentials ? "verification" : "approve")}
            >
              {credentials ? "Отправить код" : "Продолжить через Google"}
            </Button>
            {onCancel && (
              <Button variant="secondary" onClick={onCancel}>
                Отмена
              </Button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="grid min-w-0 max-w-xl gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setStage("approve");
          }}
        >
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            {wallet ? "Адрес кошелька" : "Имя пользователя Telegram"}
            <input
              autoFocus
              required
              className={kitPresentation.field}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              pattern={wallet ? "0x[a-fA-F0-9]{40}" : undefined}
              placeholder={wallet ? "0x…" : "@username"}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              {wallet
                ? "Продолжить с кошельком"
                : `Продолжить через ${meta.title}`}
            </Button>
            {onCancel && (
              <Button variant="secondary" onClick={onCancel}>
                Отмена
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

interface IEmailVerificationProps {
  email: string;
  setPassword: boolean;
  onComplete: () => void;
  onCancel?: () => void;
}

function EmailVerification({
  email,
  setPassword,
  onComplete,
  onCancel,
}: IEmailVerificationProps) {
  const [code, updateCode] = useState("");
  const [password, updatePassword] = useState("");
  const [confirmation, updateConfirmation] = useState("");
  const [error, setError] = useState("");
  const [codeSpent, setCodeSpent] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);
  const errorId = useId();

  return (
    <form
      className="grid min-w-0 max-w-xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (setPassword && password !== confirmation) {
          setError("Пароли не совпадают.");
          return;
        }
        if (code !== "123456") {
          setError("Код неверный. Запросите новый код.");
          setCodeSpent(true);
          updateCode("");
          return;
        }
        onComplete();
      }}
    >
      <p className="text-sm leading-6">
        Код отправлен на <span className="break-all font-medium">{email}</span>.
        Введите его в течение 10 минут.
      </p>
      <label className="grid min-w-0 gap-2 text-sm font-medium">
        Код подтверждения
        <input
          autoFocus
          ref={codeInput}
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          readOnly={codeSpent}
          aria-invalid={codeSpent || undefined}
          aria-describedby={codeSpent ? errorId : undefined}
          className={kitPresentation.field}
          value={code}
          onChange={(event) =>
            updateCode(event.target.value.replace(/\D/g, ""))
          }
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Код для предпросмотра: 123456.
      </p>
      {setPassword && (
        <>
          <PasswordField
            label="Новый пароль"
            autoComplete="new-password"
            required
            minLength={8}
            hint="Не менее 8 символов."
            value={password}
            onChange={(event) => updatePassword(event.target.value)}
          />
          <PasswordField
            label="Повторите пароль"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmation}
            onChange={(event) => updateConfirmation(event.target.value)}
          />
        </>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={codeSpent}>
          {setPassword ? "Добавить пароль" : "Подтвердить почту"}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            updateCode("");
            setCodeSpent(false);
            setError("");
            codeInput.current?.focus();
          }}
        >
          Отправить код повторно
        </Button>
        {onCancel && (
          <Button variant="plain" onClick={onCancel}>
            Отмена
          </Button>
        )}
      </div>
    </form>
  );
}

const actionLink =
  "inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-2";

const kitPresentation = {
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base text-foreground outline-none transition motion-reduce:transition-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60 [&[readonly]]:bg-muted aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
  muted: "text-muted-foreground",
  label: "text-sm font-semibold text-foreground",
};
function Button({
  variant = "primary",
  type = "button",
  className,
  ...props
}: ButtonControlProps<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "plain" | "danger";
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const appearances = {
    primary: "bg-primary text-primary-foreground enabled:hover:brightness-95",
    secondary:
      "border border-border bg-card text-foreground enabled:hover:bg-muted",
    plain: "text-muted-foreground enabled:hover:text-foreground",
    danger:
      "border border-destructive-border bg-destructive-surface text-destructive enabled:hover:brightness-95",
  };
  return (
    <button
      {...props}
      type={type}
      className={mergeButtonClass(
        "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition motion-reduce:transition-none enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
        appearances[variant],
        className,
      )}
    />
  );
}
function ButtonPresentation({
  variant = "primary",
  type = "button",
  className,
  ...props
}: ButtonControlProps<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "plain" | "danger";
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const appearances = {
    primary: "bg-primary text-primary-foreground enabled:hover:brightness-95",
    secondary:
      "border border-border bg-card text-foreground enabled:hover:bg-muted",
    plain: "text-muted-foreground enabled:hover:text-foreground",
    danger:
      "border border-destructive-border bg-destructive-surface text-destructive enabled:hover:brightness-95",
  };
  return (
    <button
      {...props}
      type={type}
      className={mergeButtonClass(
        "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition motion-reduce:transition-none enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
        appearances[variant],
        className,
      )}
    />
  );
}
