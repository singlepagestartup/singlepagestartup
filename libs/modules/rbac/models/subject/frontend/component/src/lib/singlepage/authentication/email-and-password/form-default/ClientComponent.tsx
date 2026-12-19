"use client";
import { internationalization, userStories } from "@sps/shared-configuration";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { cn, getLocalizedHref } from "@sps/shared-frontend-client-utils";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, LogIn } from "lucide-react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IComponentProps } from "./interface";
import { Component as RegistrationForm } from "../registration-form-default/ClientComponent";

export function Component(props: IComponentProps) {
  const pathname = usePathname();
  const pathLanguage = pathname.split("/")[1];
  const language =
    props.language ||
    internationalization.languages.find(({ code }) => code === pathLanguage)
      ?.code ||
    internationalization.defaultLanguage.code;
  const ru = language === "ru";
  const { mode } = props;
  const registration = mode === "registration";
  const forgot = mode === "forgot-password";
  const reset = mode === "reset-password";
  const headings = {
    authentication: ru ? "Войти" : "Sign in",
    registration: ru ? "Создать аккаунт" : "Create an account",
    "forgot-password": ru ? "Восстановить пароль" : "Reset your password",
    "reset-password": ru ? "Задайте новый пароль" : "Choose a new password",
  };
  const heading = headings[mode];
  const router = useRouter();
  const search = useSearchParams();
  const returnTo = search.get("returnTo");
  const { redirect } = userStories.subjectAuthentication;
  const isAllowedReturnPath =
    returnTo &&
    (redirect.allowedReturnPaths?.includes(returnTo) ||
      (/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(returnTo) &&
        redirect.allowedReturnPathPrefixes?.some(
          (prefix) => returnTo === prefix || returnTo.startsWith(`${prefix}/`),
        )));
  const requestedReturnPath = isAllowedReturnPath ? returnTo : undefined;
  function formPath(action: IComponentProps["mode"]) {
    const suffix = action === "authentication" ? "" : `/${action}`;
    return getLocalizedHref(
      pathname,
      `/rbac/subject/authentication/email-and-password${suffix}`,
    );
  }
  const embeddedSuccessHref =
    pathname === formPath(mode) ? undefined : props.successHref;
  const successHref =
    requestedReturnPath || embeddedSuccessHref || redirect.success;
  function formHref(action: IComponentProps["mode"]) {
    const path = formPath(action);
    if (requestedReturnPath) {
      const query = new URLSearchParams({ returnTo: requestedReturnPath });
      return `${path}?${query}`;
    }
    return path;
  }
  function formAction(
    action: "authentication" | "registration" | "forgot-password",
    className: string,
    label: string,
  ) {
    if (props.onModeChange) {
      return (
        <button
          type="button"
          disabled={!isHydrated}
          className={className}
          onClick={() => props.onModeChange?.(action)}
        >
          {label}
        </button>
      );
    }
    return (
      <Link className={className} href={formHref(action)}>
        {label}
      </Link>
    );
  }

  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const [fragmentCode, setFragmentCode] = useState<string | null>(null);
  useEffect(() => {
    if (!reset) {
      return;
    }
    function readCode() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      setFragmentCode(fragment.get("code"));
    }
    readCode();
    window.addEventListener("hashchange", readCode);
    return () => window.removeEventListener("hashchange", readCode);
  }, [reset]);
  const resetCode = fragmentCode || search.get("code");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState("");
  const login = subjectApi.authenticationEmailAndPasswordAuthentication({});
  const recover = subjectApi.authenticationEmailAndPasswordForgotPassword({});
  const replace = subjectApi.authenticationEmailAndPasswordResetPassword({});
  const pending = login.isPending || recover.isPending || replace.isPending;
  function finish() {
    router.push(getLocalizedHref(pathname, successHref));
    router.refresh();
  }
  const field =
    "min-h-12 w-full rounded-xl border border-border bg-card px-4 text-base focus:outline-2";
  return (
    <section
      data-module="rbac"
      data-model="subject"
      data-variant={props.variant}
      className={cn(
        "rounded-2xl border border-border bg-card p-6 sm:p-8",
        props.className,
      )}
    >
      <h2 className="flex items-center gap-3 text-xl font-semibold">
        <LogIn className="size-5" />
        {heading}
      </h2>
      {registration ? (
        <RegistrationForm
          language={language}
          isHydrated={isHydrated}
          onSuccess={finish}
          termsHref={getLocalizedHref(pathname, "/terms")}
          privacyHref={getLocalizedHref(pathname, "/privacy")}
          googleSignInHref={getLocalizedHref(
            pathname,
            "/rbac/subject/authentication/select-method",
          )}
          recoverPassword={formAction(
            "forgot-password",
            "w-fit font-semibold underline underline-offset-4",
            ru ? "Восстановить пароль" : "Reset password",
          )}
        />
      ) : (
        <form
          className="mt-7 grid gap-5"
          onSubmit={async (event) => {
            event.preventDefault();
            setStatus("");
            if (reset && password !== confirmation) {
              setStatus(
                ru ? "Пароли не совпадают." : "Passwords do not match.",
              );
              return;
            }
            try {
              if (forgot) {
                await recover.mutateAsync({ data: { email } });
                setStatus(
                  ru
                    ? "Если эта почта зарегистрирована, мы отправим ссылку для восстановления пароля."
                    : "If this email is registered, we will send a password reset link.",
                );
                return;
              }
              if (reset) {
                if (!resetCode) {
                  return;
                }
                await replace.mutateAsync({
                  data: {
                    password,
                    passwordConfirmation: confirmation,
                    code: resetCode,
                  },
                });
                setStatus(
                  ru
                    ? "Пароль обновлён. Можно войти."
                    : "Password updated. You can sign in.",
                );
                return;
              }
              await login.mutateAsync({ data: { login: email, password } });
              finish();
            } catch (error) {
              setStatus(
                error instanceof Error
                  ? error.message
                  : ru
                    ? "Не удалось войти. Повторите попытку."
                    : "Authentication failed. Please try again.",
              );
            }
          }}
        >
          {!reset && (
            <label className="grid gap-2 text-sm font-semibold">
              {ru ? "Электронная почта" : "Email"}
              <input
                disabled={!isHydrated}
                type="email"
                className={field}
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
          )}
          {!forgot && (
            <label className="grid gap-2 text-sm font-semibold">
              {ru ? "Пароль" : "Password"}
              <span className="relative">
                <input
                  disabled={!isHydrated}
                  type={visible ? "text" : "password"}
                  className={`${field} pr-12`}
                  autoComplete={reset ? "new-password" : "current-password"}
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  aria-label={
                    visible
                      ? ru
                        ? "Скрыть пароль"
                        : "Hide password"
                      : ru
                        ? "Показать пароль"
                        : "Show password"
                  }
                  disabled={!isHydrated}
                  aria-pressed={visible}
                  type="button"
                  className="absolute right-1 top-1 flex size-10 items-center justify-center text-muted-foreground"
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? (
                    <EyeOff className="size-5" />
                  ) : (
                    <Eye className="size-5" />
                  )}
                </button>
              </span>
            </label>
          )}
          {reset && (
            <label className="grid gap-2 text-sm font-semibold">
              {ru ? "Повторите пароль" : "Confirm password"}
              <input
                disabled={!isHydrated}
                type="password"
                className={field}
                autoComplete="new-password"
                minLength={8}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </label>
          )}
          {!forgot &&
            !reset &&
            formAction(
              "forgot-password",
              "text-sm underline justify-self-start",
              ru ? "Забыли пароль?" : "Forgot password?",
            )}
          {reset && !resetCode && (
            <p role="alert" className="text-sm text-destructive">
              {ru
                ? "Откройте ссылку для восстановления пароля из письма, чтобы продолжить."
                : "Open the password reset link from your email to continue."}
            </p>
          )}
          <button
            type="submit"
            disabled={
              !isHydrated ||
              pending ||
              (reset && password !== confirmation) ||
              (reset && !resetCode)
            }
            className="flex min-h-11 items-center justify-center gap-3 rounded-xl bg-primary text-primary-foreground px-5 text-sm font-semibold disabled:opacity-50"
          >
            {pending
              ? ru
                ? "Подождите…"
                : "Please wait…"
              : forgot
                ? ru
                  ? "Отправить ссылку"
                  : "Send reset link"
                : reset
                  ? ru
                    ? "Сохранить пароль"
                    : "Save password"
                  : heading}
            <ArrowRight className="size-4" />
          </button>
          {status && (
            <p
              role="status"
              className="text-sm leading-6 text-muted-foreground"
            >
              {status}
            </p>
          )}
        </form>
      )}
      {forgot || reset ? (
        formAction(
          "authentication",
          "mt-6 block w-full text-center text-sm font-semibold underline",
          ru ? "Вернуться ко входу" : "Back to sign in",
        )
      ) : (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {registration
            ? ru
              ? "Уже есть аккаунт? "
              : "Already have an account? "
            : ru
              ? "Ещё нет аккаунта? "
              : "No account yet? "}
          {formAction(
            registration ? "authentication" : "registration",
            "font-semibold text-foreground underline",
            registration
              ? ru
                ? "Войти"
                : "Sign in"
              : ru
                ? "Создать аккаунт"
                : "Create an account",
          )}
        </p>
      )}
    </section>
  );
}
