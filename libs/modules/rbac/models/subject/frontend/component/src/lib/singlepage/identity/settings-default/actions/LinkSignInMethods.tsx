"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  memo,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IModel as IIdentity } from "@sps/rbac/models/identity/sdk/model";
import { getLocalizedHref } from "@sps/shared-frontend-client-utils";
import { Button, Input } from "@sps/shared-ui-shadcn";

interface IIdentityMethod {
  id: IIdentity["id"];
  provider: IIdentity["provider"];
  email: IIdentity["email"];
}

interface ILinkSignInMethodsProps {
  subjectId: string;
  identities: IIdentityMethod[];
  language: string;
  onChanged: () => void;
}

const signIn = "/rbac/subject/authentication/select-method";
const forgotPassword =
  "/rbac/subject/authentication/email-and-password/forgot-password";

export function LinkSignInMethods({
  subjectId,
  identities,
  language,
  onChanged,
}: ILinkSignInMethodsProps) {
  const hasPassword = identities.some(
    ({ provider }) => provider === "email_and_password",
  );
  const hasGoogle = identities.some(
    ({ provider }) => provider === "oauth_google",
  );
  return (
    <div className="space-y-3">
      <Suspense>
        <OAuthReturn ru={language === "ru"} hasGoogle={hasGoogle} />
      </Suspense>
      {identities
        .filter(
          ({ provider, email }) =>
            Boolean(email) &&
            ((provider === "email_and_password" && !hasGoogle) ||
              (provider === "oauth_google" && !hasPassword)),
        )
        .map((identity) => (
          <LinkMethod
            key={identity.id}
            subjectId={subjectId}
            identity={identity}
            language={language}
            onChanged={onChanged}
          />
        ))}
    </div>
  );
}

function OAuthReturn({ ru, hasGoogle }: { ru: boolean; hasGoogle: boolean }) {
  const params = useSearchParams();
  if (hasGoogle && params.get("oauthLinked") === "google") {
    return (
      <p role="status" className="text-sm">
        {ru
          ? "Google подключён к вашему аккаунту."
          : "Google is linked to your account."}
      </p>
    );
  }
  switch (params.get("oauthError")) {
    case "oauth_link_requires_verification":
      return (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? "Подтвердите текущую почту и выберите аккаунт Google с тем же адресом."
            : "Verify your current email and choose the Google account using that address."}
        </p>
      );
    case "oauth_identity_already_linked":
    case "oauth_existing_account":
      return <AccessRecovery ru={ru} password={false} />;
    default:
      return null;
  }
}

function AccessRecovery({ ru, password }: { ru: boolean; password: boolean }) {
  const pathname = usePathname();
  return (
    <div role="alert" className="grid gap-2 text-sm text-foreground">
      <p>
        {ru
          ? "Войдите существующим способом, затем откройте «Способы входа» в настройках."
          : "Sign in with your existing method, then open Sign-in methods in Settings."}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          className="underline underline-offset-4"
          href={getLocalizedHref(pathname, signIn)}
        >
          {ru ? "Войти" : "Sign in"}
        </Link>
        <Link
          className="underline underline-offset-4"
          href={
            password
              ? "https://accounts.google.com/signin/recovery"
              : getLocalizedHref(pathname, forgotPassword)
          }
        >
          {ru ? "Восстановить доступ" : "Recover access"}
        </Link>
      </div>
    </div>
  );
}

interface ILinkMethodProps extends Omit<ILinkSignInMethodsProps, "identities"> {
  identity: IIdentityMethod;
}

interface IChallenge {
  id: string;
  expiresAt: number;
}

const LinkMethod = memo(function LinkMethod({
  subjectId,
  identity,
  language,
  onChanged,
}: ILinkMethodProps) {
  const ru = language === "ru";
  const password = identity.provider === "oauth_google";
  const login = identity.email ?? "";
  const intent = password ? "add-password" : "link-google";
  const title = password
    ? ru
      ? "Добавить пароль"
      : "Add a password"
    : ru
      ? "Подключить Google"
      : "Connect Google";
  const id = useId();
  const codeInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [challenge, setChallenge] = useState<IChallenge>();
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatedPassword, setRepeatedPassword] = useState("");
  const [codeSpent, setCodeSpent] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const [retryAt, setRetryAt] = useState(0);
  const [recovery, setRecovery] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const requestPassword = api.authenticationEmailAndPasswordRegistrationCode(
    {},
  );
  const finishPassword = api.authenticationEmailAndPasswordRegistration({});
  const requestEmail = api.identityChangeEmailRequest();
  const verifyEmail = api.identityChangeEmailVerify();
  const startGoogle = api.authenticationOAuthStart({ mute: true });
  const pending =
    requestPassword.isPending ||
    finishPassword.isPending ||
    requestEmail.isPending ||
    verifyEmail.isPending ||
    startGoogle.isPending;
  const expired = Boolean(challenge && challenge.expiresAt <= clock);
  const retrySeconds = Math.ceil(Math.max(0, retryAt - clock) / 1000);
  const timerActive =
    open && (retrySeconds > 0 || Boolean(challenge && !expired));

  useEffect(() => {
    if (!timerActive) {
      return;
    }
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [timerActive]);

  function close() {
    setOpen(false);
    setChallenge(undefined);
    setCode("");
    setNewPassword("");
    setRepeatedPassword("");
    setError("");
    setRecovery(false);
    trigger.current?.focus();
  }

  function displayError(failure: unknown, fallback: string) {
    if (failure instanceof Error && "status" in failure) {
      switch (failure.status) {
        case 401:
        case 403:
        case 409:
          setRecovery(true);
          setNewPassword("");
          setRepeatedPassword("");
          return;
        case 429: {
          const now = Date.now();
          const seconds =
            "retryAfterSeconds" in failure &&
            typeof failure.retryAfterSeconds === "number"
              ? failure.retryAfterSeconds
              : 60;
          setClock(now);
          setRetryAt(now + seconds * 1000);
          setError(
            ru
              ? "Подождите перед повторной отправкой кода."
              : "Wait before requesting another code.",
          );
          return;
        }
      }
    }
    setError(fallback);
  }

  async function send() {
    if (busy.current || retryAt > Date.now()) {
      return;
    }
    busy.current = true;
    setError("");
    try {
      const result =
        intent === "add-password"
          ? await requestPassword.mutateAsync({
              data: {
                login,
                purpose: intent,
                previousChallengeId: challenge?.id,
                language,
              },
            })
          : await requestEmail.mutateAsync({
              id: subjectId,
              identityId: identity.id,
              data: { language },
            });
      const now = Date.now();
      setClock(now);
      setRetryAt(
        now +
          ("retryAfterSeconds" in result ? result.retryAfterSeconds : 60) *
            1000,
      );
      setChallenge({
        id: result.challengeId,
        expiresAt: now + result.expiresInSeconds * 1000,
      });
      setCode("");
      setCodeSpent(false);
      codeInput.current?.focus();
    } catch (failure) {
      displayError(
        failure,
        ru
          ? "Не удалось отправить код. Попробуйте ещё раз."
          : "Could not send the code. Try again.",
      );
    } finally {
      busy.current = false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy.current ||
      !challenge ||
      codeSpent ||
      challenge.expiresAt <= Date.now()
    ) {
      return;
    }
    if (password && newPassword !== repeatedPassword) {
      setError(ru ? "Пароли не совпадают." : "The passwords do not match.");
      return;
    }

    busy.current = true;
    setError("");
    try {
      if (intent === "add-password") {
        await finishPassword.mutateAsync({
          data: {
            login,
            purpose: intent,
            password: newPassword,
            challengeId: challenge.id,
            code,
          },
        });
        close();
        setComplete(true);
        onChanged();
        return;
      }

      const result = await verifyEmail.mutateAsync({
        id: subjectId,
        identityId: identity.id,
        data: { challengeId: challenge.id, code },
      });
      if (result.stage !== "current-verified") {
        throw new Error("Missing current email verification");
      }
      const target = await startGoogle.mutateAsync({
        provider: "google",
        data: {
          flow: "link",
          redirectTo: window.location.pathname,
          identityId: identity.id,
          verificationId: result.verificationId,
        },
      });
      window.location.assign(target.authorizationUrl);
    } catch (failure) {
      setCodeSpent(true);
      setCode("");
      codeInput.current?.focus();
      displayError(
        failure,
        ru
          ? "Не удалось подтвердить адрес. Запросите новый код."
          : "Could not verify the address. Request a new code.",
      );
    } finally {
      busy.current = false;
    }
  }

  if (complete) {
    return (
      <p role="status" className="text-sm">
        {ru
          ? "Пароль добавлен. Теперь можно входить через Google или с паролем."
          : "Password added. You can now sign in with Google or your password."}
      </p>
    );
  }

  return (
    <div className="min-w-0">
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        className="min-h-11"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={pending}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {title}
      </Button>
      {open && (
        <div
          id={id}
          className="mt-3 grid max-w-xl gap-3 rounded-xl border border-border bg-muted p-4 sm:p-5"
        >
          {recovery ? (
            <AccessRecovery ru={ru} password={password} />
          ) : !challenge ? (
            <>
              <p className="break-all text-sm">
                {ru
                  ? "Отправим код подтверждения на"
                  : "We'll send a verification code to"}{" "}
                <strong>{login}</strong>.
              </p>
              <Button
                type="button"
                className="min-h-11 w-fit"
                disabled={pending || retrySeconds > 0}
                onClick={() => void send()}
              >
                {pending
                  ? ru
                    ? "Отправляем…"
                    : "Sending…"
                  : ru
                    ? "Отправить код"
                    : "Send code"}
              </Button>
            </>
          ) : (
            <form className="grid gap-3" onSubmit={submit}>
              <p className="break-all text-sm">
                {ru ? "Код отправлен на" : "Code sent to"}{" "}
                <strong>{login}</strong>.
              </p>
              {expired && (
                <p role="status" className="text-sm">
                  {ru
                    ? "Срок действия кода истёк. Запросите новый."
                    : "The code expired. Request a new one."}
                </p>
              )}
              <label className="grid gap-2 text-sm font-medium">
                {ru ? "Код подтверждения" : "Verification code"}
                <Input
                  ref={codeInput}
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  readOnly={codeSpent || expired}
                  aria-invalid={codeSpent || undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.replace(/\D/g, ""));
                    setError("");
                  }}
                />
              </label>
              {password && (
                <>
                  <label className="grid gap-2 text-sm font-medium">
                    {ru ? "Новый пароль" : "New password"}
                    <Input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-medium">
                    {ru ? "Повторите пароль" : "Repeat password"}
                    <Input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={repeatedPassword}
                      onChange={(event) =>
                        setRepeatedPassword(event.target.value)
                      }
                    />
                  </label>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  className="min-h-11"
                  disabled={pending || expired || codeSpent}
                >
                  {pending
                    ? ru
                      ? "Подождите…"
                      : "Please wait…"
                    : password
                      ? title
                      : ru
                        ? "Подтвердить и продолжить через Google"
                        : "Verify and continue with Google"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pending || retrySeconds > 0}
                  onClick={() => void send()}
                >
                  {ru ? "Отправить код ещё раз" : "Resend code"}
                  {retrySeconds > 0 && ` (${retrySeconds} s)`}
                </Button>
              </div>
            </form>
          )}
          {error && (
            <p
              id={`${id}-error`}
              role="alert"
              className="text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 w-fit"
            disabled={pending}
            onClick={close}
          >
            {ru ? "Отмена" : "Cancel"}
          </Button>
        </div>
      )}
    </div>
  );
});
