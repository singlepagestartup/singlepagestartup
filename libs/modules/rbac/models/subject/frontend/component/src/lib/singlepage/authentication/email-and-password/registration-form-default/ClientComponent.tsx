"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  AUTHENTICATION_STORAGE_EVENT,
  readAuthenticationTokens,
  type IResult,
} from "@sps/rbac/models/subject/sdk/client";

interface IRegistrationFormProps {
  language: string;
  isHydrated: boolean;
  onSuccess: () => void;
  termsHref: string;
  privacyHref: string;
  googleSignInHref: string;
  recoverPassword: ReactNode;
}

interface IChallenge {
  id: string;
  expiresAt: number;
  jwt: string | undefined;
}

interface IFailure {
  message: string;
  field?: "code" | "password" | "confirmation";
  conflict?: "google" | "password";
}

const fieldClassName =
  "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground aria-invalid:border-destructive";
const actionClassName =
  "inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 disabled:opacity-60 disabled:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const submitClassName =
  "min-h-11 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

interface IPasswordFieldProps {
  id: string;
  name: string;
  label: string;
  errorId?: string;
  visible: boolean;
  toggle: () => void;
  language: string;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
}

function PasswordField(props: IPasswordFieldProps) {
  const ru = props.language === "ru";
  const visibility = props.visible
    ? ru
      ? "Скрыть"
      : "Hide"
    : ru
      ? "Показать"
      : "Show";
  return (
    <label htmlFor={props.id} className="grid gap-2 text-sm font-semibold">
      <span className={props.errorId ? "text-destructive" : undefined}>
        {props.label}
      </span>
      <span className="relative">
        <input
          id={props.id}
          className={fieldClassName + " pr-12"}
          type={props.visible ? "text" : "password"}
          name={props.name}
          value={props.value}
          autoComplete="new-password"
          aria-invalid={props.errorId ? true : undefined}
          aria-describedby={props.errorId}
          readOnly={props.readOnly}
          onChange={(event) => props.onChange(event.target.value)}
          required
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          onClick={props.toggle}
          aria-label={`${visibility} ${props.label.toLocaleLowerCase()}`}
          aria-pressed={props.visible}
        >
          {props.visible ? (
            <EyeOff className="size-4" />
          ) : (
            <Eye className="size-4" />
          )}
        </button>
      </span>
    </label>
  );
}

function responseStatus(error: unknown) {
  return error instanceof Error && "status" in error ? error.status : undefined;
}

function retryDeadline(error: unknown) {
  if (
    error instanceof Error &&
    "retryAfterSeconds" in error &&
    typeof error.retryAfterSeconds === "number" &&
    Number.isFinite(error.retryAfterSeconds) &&
    error.retryAfterSeconds > 0
  ) {
    return Date.now() + error.retryAfterSeconds * 1000;
  }
  return 0;
}

type TChallengeResponse =
  IResult["IAuthenticationEmailAndPasswordRegistrationCodeResult"];

export function Component(props: IRegistrationFormProps) {
  const ru = props.language === "ru";
  const id = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const outstanding = useRef<AbortController | undefined>(undefined);
  const completing = useRef(false);
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState<IChallenge>();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [failure, setFailure] = useState<IFailure>();
  const [codeUsed, setCodeUsed] = useState(false);
  const [now, setNow] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [verifyAt, setVerifyAt] = useState(0);
  const [focus, setFocus] = useState<"email" | "code">();
  const issue = api.authenticationEmailAndPasswordRegistrationCode({});
  const complete = api.authenticationEmailAndPasswordRegistration({
    reactQueryOptions: { onError: () => undefined },
  });
  const pending = issue.isPending || complete.isPending;

  const sessionMessage = ru
    ? "Сеанс изменился. Запросите новый код."
    : "Your session changed. Request a new code.";
  const expired = Boolean(challenge && now >= challenge.expiresAt);
  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const verifySeconds = Math.max(0, Math.ceil((verifyAt - now) / 1000));
  const clockRunning = Boolean(
    waitSeconds || verifySeconds || (challenge && !expired),
  );

  const clearChallenge = useCallback(() => {
    setChallenge(undefined);
    setCode("");
    setCodeUsed(false);
    setPassword("");
    setConfirmation("");
    setVisible(false);
    setConfirmVisible(false);
    setAcceptedTerms(false);
    setResendAt(0);
    setVerifyAt(0);
    setFocus("email");
  }, []);

  useEffect(() => () => outstanding.current?.abort(), []);

  useEffect(() => {
    if (!challenge) return;
    function observeSession() {
      if (
        completing.current ||
        challenge?.jwt === readAuthenticationTokens().jwt
      ) {
        return;
      }
      clearChallenge();
      setFailure({ message: sessionMessage });
    }
    window.addEventListener(AUTHENTICATION_STORAGE_EVENT, observeSession);
    window.addEventListener("focus", observeSession);
    window.addEventListener("storage", observeSession);
    return () => {
      window.removeEventListener(AUTHENTICATION_STORAGE_EVENT, observeSession);
      window.removeEventListener("focus", observeSession);
      window.removeEventListener("storage", observeSession);
    };
  }, [challenge, clearChallenge, sessionMessage]);

  useEffect(() => {
    if (!clockRunning) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [clockRunning]);

  useEffect(() => {
    if (!focus) return;
    const field = focus === "email" ? emailInput.current : codeInput.current;
    field?.focus();
    setFocus(undefined);
  }, [challenge, focus]);

  function acceptChallenge(
    result: TChallengeResponse,
    jwt: string | undefined,
  ) {
    const receivedAt = Date.now();
    setNow(receivedAt);
    setChallenge({
      id: result.challengeId,
      expiresAt: receivedAt + result.expiresInSeconds * 1000,
      jwt,
    });
    setResendAt(receivedAt + result.retryAfterSeconds * 1000);
    setCode("");
    setCodeUsed(false);
    setFocus("code");
  }

  async function sendCode() {
    if (outstanding.current || Date.now() < resendAt) return;
    const operation = new AbortController();
    outstanding.current = operation;
    setFailure(undefined);
    let jwt = readAuthenticationTokens().jwt;
    try {
      if (challenge && challenge.jwt !== jwt) {
        clearChallenge();
        setFailure({ message: sessionMessage });
        return;
      }
      const result = await issue.mutateAsync({
        options: { signal: operation.signal },
        data: {
          login: email.trim(),
          previousChallengeId: challenge?.id,
          language: props.language,
        },
        onUnauthorized: () => {
          jwt = undefined;
        },
      });
      if (operation.signal.aborted) return;
      if (readAuthenticationTokens().jwt !== jwt) {
        clearChallenge();
        setFailure({ message: sessionMessage });
        return;
      }
      acceptChallenge(result, jwt);
    } catch (error) {
      if (operation.signal.aborted) return;
      switch (responseStatus(error)) {
        case 401:
          clearChallenge();
          setFailure({ message: sessionMessage });
          break;
        case 429:
          setNow(Date.now());
          setResendAt(retryDeadline(error));
          setFailure({
            message: ru
              ? "Слишком много запросов. Подождите перед повторной отправкой."
              : "Too many requests. Wait before requesting another code.",
          });
          setFocus(challenge ? "code" : "email");
          break;
        default:
          setFailure({
            message: ru
              ? "Не удалось отправить код. Попробуйте ещё раз."
              : "We couldn’t send the code. Try again.",
          });
          setFocus(challenge ? "code" : "email");
          break;
      }
    } finally {
      outstanding.current = undefined;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (outstanding.current) return;
    if (!challenge) {
      if (emailInput.current?.reportValidity()) await sendCode();
      return;
    }

    if (
      codeUsed ||
      Date.now() >= challenge.expiresAt ||
      Date.now() < verifyAt
    ) {
      setNow(Date.now());
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setFailure({
        field: "code",
        message: ru ? "Введите шестизначный код." : "Enter the six-digit code.",
      });
      setFocus("code");
      return;
    }
    if (password.length < 8 || new Blob([password]).size > 72) {
      setFailure({
        field: "password",
        message: ru
          ? "Пароль должен содержать не менее 8 символов и занимать не более 72 байт."
          : "Use at least eight characters and no more than 72 bytes.",
      });
      const field = event.currentTarget.elements.namedItem("password");
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    if (password !== confirmation) {
      setFailure({
        field: "confirmation",
        message: ru ? "Пароли не совпадают." : "Passwords do not match.",
      });
      const field = event.currentTarget.elements.namedItem("confirmation");
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    if (!acceptedTerms) {
      const field = event.currentTarget.elements.namedItem("terms");
      if (field instanceof HTMLElement) field.focus();
      return;
    }

    const operation = new AbortController();
    outstanding.current = operation;
    completing.current = true;
    setFailure(undefined);
    try {
      if (readAuthenticationTokens().jwt !== challenge.jwt) {
        clearChallenge();
        setFailure({ message: sessionMessage });
        return;
      }
      await complete.mutateAsync({
        options: { signal: operation.signal },
        data: {
          login: email.trim(),
          challengeId: challenge.id,
          code,
          password,
        },
      });
      if (operation.signal.aborted) return;
      clearChallenge();
      props.onSuccess();
    } catch (error) {
      if (operation.signal.aborted) return;
      const status = responseStatus(error);
      if (
        status === 401 ||
        (error instanceof Error &&
          error.name === "RegistrationSessionChangedError")
      ) {
        clearChallenge();
        setFailure({ message: sessionMessage });
      } else if (status === 409) {
        const google = error instanceof Error && /Google/i.test(error.message);
        setCodeUsed(true);
        setFailure(
          google
            ? {
                conflict: "google",
                message: ru
                  ? "Войдите через Google и добавьте пароль в настройках аккаунта."
                  : "Sign in with Google and add a password in your account settings.",
              }
            : {
                conflict: "password",
                message: ru
                  ? "Для этого адреса уже есть пароль. Войдите или восстановите доступ."
                  : "This email already has a password. Sign in or reset your password.",
              },
        );
        setFocus("code");
      } else if (status === 400) {
        setCodeUsed(true);
        setFailure({
          field: "code",
          message: ru
            ? "Код неверный или срок его действия истёк. Запросите новый код."
            : "This code is incorrect or has expired. Request a new code.",
        });
        setFocus("code");
      } else if (status === 429) {
        setNow(Date.now());
        setVerifyAt(retryDeadline(error));
        setFailure({
          message: ru
            ? "Слишком много попыток. Попробуйте позже."
            : "Too many attempts. Try again later.",
        });
        setFocus("code");
      } else {
        setFailure({
          message: ru
            ? "Не удалось завершить регистрацию. Попробуйте ещё раз."
            : "We couldn’t complete registration. Try again.",
        });
        setFocus("code");
      }
    } finally {
      completing.current = false;
      outstanding.current = undefined;
    }
  }

  const expiredMessage = ru
    ? "Срок действия кода истёк. Запросите новый код."
    : "This code has expired. Request a new code.";
  const message = failure?.message ?? (expired ? expiredMessage : undefined);
  const errorId = `${id}-status`;
  const codeInvalid =
    failure?.field === "code" || (expired && !failure?.conflict);

  useEffect(() => {
    if (!message) return;
    toast.error(message, { id: errorId });
    return () => {
      toast.dismiss(errorId);
    };
  }, [message, errorId]);

  const sending = ru ? "Отправляем код…" : "Sending code…";
  const verifying = ru ? "Проверяем код…" : "Verifying code…";
  const send = ru ? "Отправить код подтверждения" : "Send verification code";
  const resend = waitSeconds
    ? ru
      ? `Повторная отправка через ${waitSeconds} с`
      : `Send a new code in ${waitSeconds}s`
    : ru
      ? "Отправить новый код"
      : "Send a new code";

  return (
    <form className="mt-7 grid gap-5" onSubmit={submit}>
      {pending && (
        <p className="sr-only" role="status">
          {issue.isPending ? sending : verifying}
        </p>
      )}
      {!challenge ? (
        <>
          <label className="grid gap-2 text-sm font-semibold">
            {ru ? "Электронная почта" : "Email"}
            <input
              ref={emailInput}
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={!props.isHydrated}
              readOnly={pending}
              className={fieldClassName}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setFailure(undefined);
              }}
            />
          </label>
          <button
            type="submit"
            className={submitClassName}
            disabled={!props.isHydrated || pending || waitSeconds > 0}
          >
            {issue.isPending ? sending : waitSeconds ? resend : send}
          </button>
        </>
      ) : (
        <>
          <div>
            <p
              className="break-words text-sm text-muted-foreground"
              role="status"
            >
              {ru ? "Мы отправили код на адрес" : "We sent a code to"}{" "}
              <strong>{email}</strong>
            </p>
            <button
              type="button"
              className={actionClassName}
              disabled={pending}
              onClick={() => {
                clearChallenge();
                setFailure(undefined);
              }}
            >
              {ru ? "Изменить адрес" : "Change email address"}
            </button>
          </div>
          <div>
            <label className="grid gap-2 text-sm font-semibold">
              <span className={codeInvalid ? "text-destructive" : undefined}>
                {ru ? "Код подтверждения" : "Verification code"}
              </span>
              <input
                ref={codeInput}
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                className={fieldClassName}
                value={code}
                readOnly={pending || codeUsed || expired}
                aria-invalid={codeInvalid || undefined}
                aria-describedby={codeInvalid ? errorId : undefined}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setFailure(undefined);
                }}
              />
            </label>
            <button
              type="button"
              className={actionClassName}
              disabled={pending || waitSeconds > 0}
              onClick={sendCode}
            >
              {issue.isPending ? sending : resend}
            </button>
          </div>
          <PasswordField
            id={`${id}-password`}
            language={props.language}
            name="password"
            label={ru ? "Пароль" : "Password"}
            errorId={failure?.field === "password" ? errorId : undefined}
            value={password}
            visible={visible}
            toggle={() => setVisible((current) => !current)}
            onChange={(value) => {
              setPassword(value);
              if (
                failure?.field === "password" ||
                failure?.field === "confirmation"
              ) {
                setFailure(undefined);
              }
            }}
            readOnly={pending}
          />
          <PasswordField
            id={`${id}-confirmation`}
            language={props.language}
            name="confirmation"
            label={ru ? "Повторите пароль" : "Confirm password"}
            errorId={failure?.field === "confirmation" ? errorId : undefined}
            value={confirmation}
            visible={confirmVisible}
            toggle={() => setConfirmVisible((current) => !current)}
            onChange={(value) => {
              setConfirmation(value);
              if (failure?.field === "confirmation") setFailure(undefined);
            }}
            readOnly={pending}
          />
          <div className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
            <input
              type="checkbox"
              id={`${id}-terms`}
              name="terms"
              aria-labelledby={`${id}-terms-copy`}
              className="mt-1 size-4 shrink-0 appearance-auto accent-foreground"
              required
              checked={acceptedTerms}
              disabled={pending}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
            />
            <span id={`${id}-terms-copy`}>
              <label htmlFor={`${id}-terms`}>
                {ru ? "Я принимаю" : "I agree to the"}
              </label>{" "}
              <Link
                className="text-foreground underline"
                href={props.termsHref}
              >
                {ru ? "Условия использования" : "Terms of Service"}
              </Link>{" "}
              {ru ? "и" : "and"}{" "}
              <Link
                className="text-foreground underline"
                href={props.privacyHref}
              >
                {ru ? "Политику конфиденциальности" : "Privacy Policy"}
              </Link>
            </span>
          </div>
          <button
            type="submit"
            className={submitClassName}
            disabled={pending || codeUsed || expired || verifySeconds > 0}
          >
            {complete.isPending
              ? verifying
              : ru
                ? "Создать аккаунт"
                : "Create account"}
          </button>
        </>
      )}
      {message && (
        <div
          id={errorId}
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm leading-5 text-destructive"
        >
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <div className="grid min-w-0 gap-1">
            {message}
            {failure?.conflict === "google" && (
              <Link href={props.googleSignInHref} className={actionClassName}>
                {ru ? "Перейти ко входу" : "Go to sign in"}
              </Link>
            )}
            {failure?.conflict === "password" && props.recoverPassword}
          </div>
        </div>
      )}
    </form>
  );
}
