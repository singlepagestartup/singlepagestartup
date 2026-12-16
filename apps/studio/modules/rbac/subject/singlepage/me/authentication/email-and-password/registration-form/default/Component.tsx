import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Component as SharedIcon } from "../../../../../../../../shared/icon";
import type {
  IComponentProps,
  IRegistrationPreview,
  ISubjectRegistrationFormDefaultProps,
} from "./interface";

export type { ISubjectRegistrationFormDefaultProps } from "./interface";

const demoEmail = "you@example.com";
const demoCode = "123456";
const codeLifetimeMs = 10 * 60 * 1000;
const resendWaitMs = 60 * 1000;

const focusStyle =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const primaryButton = `inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground enabled:hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 ${focusStyle}`;
const textAction = `inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 ${focusStyle}`;

type TField = "email" | "code" | "password" | "confirmation" | "terms";
type TStep = "email" | "code" | "complete";
type TFeedback = "delivery-error" | "rate-limited" | "invalid-code";

interface IRegistrationFormProps {
  copy: ISubjectRegistrationFormDefaultProps;
  preview?: IRegistrationPreview;
  headingIcon?: ReactNode;
}

interface IFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  errorId?: string;
  hint?: string;
  visibility?: { show: string; hide: string };
}

function Field({
  id,
  label,
  error,
  errorId,
  hint,
  visibility,
  className,
  ...props
}: IFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={id}
        className={`block text-sm font-semibold ${error ? "text-destructive" : ""}`}
      >
        {label}
      </label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={visibility ? (visible ? "text" : "password") : props.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [hint && `${id}-hint`, error && (errorId ?? `${id}-error`)]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={[
            "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base outline-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card aria-invalid:border-destructive",
            visibility ? "pr-14" : "",
            className,
          ].join(" ")}
        />
        {visibility && (
          <button
            type="button"
            aria-label={`${visible ? visibility.hide : visibility.show} ${label.toLocaleLowerCase()}`}
            aria-pressed={visible}
            className={`absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted-foreground ${focusStyle}`}
            onClick={() => setVisible((current) => !current)}
          >
            <SharedIcon
              name={visible ? "eye-slash" : "eye"}
              variant="phosphor"
            />
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && !errorId && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function RegistrationForm({
  copy,
  preview,
  headingIcon,
}: IRegistrationFormProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fixture = preview?.state ?? "email";
  const [now, setNow] = useState(Date.now);
  const [step, setStep] = useState<TStep>(() => {
    if (fixture === "complete") return "complete";
    if (
      fixture === "code" ||
      fixture === "expired" ||
      fixture === "invalid-code"
    )
      return "code";
    return "email";
  });
  const [email, setEmail] = useState(fixture === "email" ? "" : demoEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [expiresAt, setExpiresAt] = useState(
    fixture === "expired" ? now - 1 : now + codeLifetimeMs,
  );
  const [resendAt, setResendAt] = useState(
    fixture === "rate-limited" ? now + 10000 : 0,
  );
  const [pending, setPending] = useState<"sending" | "verifying">();
  const [feedback, setFeedback] = useState<TFeedback | undefined>(
    fixture === "delivery-error" ||
      fixture === "rate-limited" ||
      fixture === "invalid-code"
      ? fixture
      : undefined,
  );
  const [errors, setErrors] = useState<Partial<Record<TField, string>>>({});
  const [focus, setFocus] = useState<{ target: TField | "complete" }>();

  const expired = step === "code" && now >= expiresAt;
  const codeUnavailable = expired || feedback === "invalid-code";
  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const waitingToResend = waitSeconds > 0;
  const visibility = {
    show: copy.showPasswordLabel,
    hide: copy.hidePasswordLabel,
  };

  useEffect(() => {
    if (step === "complete") return;
    if (!waitingToResend && (step !== "code" || expired)) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [expired, step, waitingToResend]);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (focus)
      root.current
        ?.querySelector<HTMLElement>(`[id="${id}-${focus.target}"]`)
        ?.focus();
  }, [focus, id]);

  function updateField(field: TField) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function run(action: "sending" | "verifying", done: () => void) {
    if (timer.current !== null) return;
    setPending(action);
    timer.current = setTimeout(() => {
      timer.current = null;
      setPending(undefined);
      done();
    }, preview?.responseTimeMs ?? 450);
  }

  function sendCode() {
    if (waitSeconds || pending) return;
    run("sending", () => {
      const sentAt = Date.now();
      setNow(sentAt);
      setExpiresAt(sentAt + codeLifetimeMs);
      setResendAt(sentAt + resendWaitMs);
      setFeedback(undefined);
      setErrors({});
      setCode("");
      setStep("code");
      setFocus({ target: "code" });
    });
  }

  function changeEmail() {
    setCode("");
    setPassword("");
    setConfirmation("");
    setAcceptedTerms(false);
    setFeedback(undefined);
    setErrors({});
    setResendAt(0);
    setStep("email");
    setFocus({ target: "email" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === "email") {
      const field = event.currentTarget.elements.namedItem("email");
      if (!(field instanceof HTMLInputElement) || !field.validity.valid) {
        setErrors({ email: copy.invalidEmail });
        setFocus({ target: "email" });
      } else {
        sendCode();
      }
      return;
    }

    if (pending || codeUnavailable) return;
    if (Date.now() >= expiresAt) {
      setNow(Date.now());
      setFocus({ target: "code" });
      return;
    }
    const nextErrors: Partial<Record<TField, string>> = {};
    if (code.length !== demoCode.length) nextErrors.code = copy.incompleteCode;
    if (password.length < 8) nextErrors.password = copy.shortPassword;
    if (!confirmation || confirmation !== password)
      nextErrors.confirmation = copy.passwordsDiffer;
    if (!acceptedTerms) nextErrors.terms = copy.agreementRequired;
    const firstError = (Object.keys(nextErrors) as TField[])[0];
    setErrors(nextErrors);
    if (firstError) {
      setFocus({ target: firstError });
      return;
    }

    run("verifying", () => {
      if (Date.now() >= expiresAt) {
        setNow(Date.now());
        setFocus({ target: "code" });
        return;
      }

      if (code !== demoCode) {
        setFeedback("invalid-code");
        setFocus({ target: "code" });
        return;
      }

      setCode("");
      setPassword("");
      setConfirmation("");
      setAcceptedTerms(false);
      setFeedback(undefined);
      setStep("complete");
      setFocus({ target: "complete" });
    });
  }

  const alert = expired
    ? copy.expiredCode
    : feedback === "invalid-code"
      ? copy.wrongCode
      : feedback === "delivery-error"
        ? copy.deliveryError
        : feedback === "rate-limited" && waitSeconds
          ? copy.rateLimited
          : undefined;
  const sendLabel = pending === "sending" ? copy.sendingLabel : copy.sendLabel;
  const resendLabel = waitSeconds
    ? copy.resendWaitLabel.replace("{seconds}", String(waitSeconds))
    : copy.resendLabel;

  return (
    <div ref={root} className="min-w-0">
      <h2
        id={`${id}-title`}
        className="flex items-center gap-3 text-xl font-semibold"
      >
        {headingIcon}
        {copy.title}
      </h2>
      {step === "email" && copy.description && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {copy.description}
        </p>
      )}
      {copy.demoNote && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {copy.demoNote}
        </p>
      )}
      {step === "complete" ? (
        <div className="mt-6 grid gap-3">
          <h3
            id={`${id}-complete`}
            tabIndex={-1}
            className="text-lg font-semibold"
          >
            {copy.successTitle}
          </h3>
          {copy.successDescription && (
            <p className="text-sm leading-6 text-muted-foreground">
              {copy.successDescription}
            </p>
          )}
          <a className={primaryButton} href={copy.continueHref}>
            {copy.continueLabel}
          </a>
        </div>
      ) : (
        <>
          {pending && (
            <p role="status" className="sr-only">
              {pending === "sending" ? copy.sendingLabel : copy.verifyingLabel}
            </p>
          )}
          <form
            aria-labelledby={`${id}-title`}
            className="mt-6 grid gap-5"
            noValidate
            onSubmit={submit}
          >
            {step === "email" ? (
              <>
                <Field
                  id={`${id}-email`}
                  label={copy.emailLabel}
                  placeholder={copy.emailPlaceholder}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  readOnly={!!pending}
                  error={errors.email}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFeedback(undefined);
                    updateField("email");
                  }}
                />
                <button
                  type="submit"
                  className={primaryButton}
                  disabled={!!pending || waitSeconds > 0}
                >
                  {waitSeconds ? resendLabel : sendLabel}
                </button>
              </>
            ) : (
              <>
                <div>
                  <h3 className="font-semibold">{copy.confirmationTitle}</h3>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {copy.sentToLabel} <strong>{email}</strong>
                  </p>
                  <button
                    className={textAction}
                    type="button"
                    disabled={!!pending}
                    onClick={changeEmail}
                  >
                    {copy.changeEmailLabel}
                  </button>
                </div>
                <div>
                  <Field
                    id={`${id}-code`}
                    label={copy.codeLabel}
                    hint={copy.codeHint.replace("{code}", demoCode)}
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    readOnly={!!pending || codeUnavailable}
                    error={codeUnavailable ? alert : errors.code}
                    errorId={codeUnavailable ? `${id}-status` : undefined}
                    value={code}
                    onChange={(event) => {
                      setCode(
                        event.target.value.replace(/\D/g, "").slice(0, 6),
                      );
                      updateField("code");
                    }}
                  />
                  <button
                    className={textAction}
                    type="button"
                    disabled={!!pending || waitSeconds > 0}
                    onClick={sendCode}
                  >
                    {pending === "sending" ? copy.sendingLabel : resendLabel}
                  </button>
                </div>
                <Field
                  id={`${id}-password`}
                  label={copy.passwordLabel}
                  placeholder={copy.passwordPlaceholder}
                  visibility={visibility}
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  readOnly={!!pending}
                  error={errors.password}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    updateField("password");
                  }}
                />
                <Field
                  id={`${id}-confirmation`}
                  label={copy.confirmLabel}
                  placeholder={copy.confirmPlaceholder}
                  visibility={visibility}
                  name="confirmation"
                  autoComplete="new-password"
                  required
                  readOnly={!!pending}
                  error={errors.confirmation}
                  value={confirmation}
                  onChange={(event) => {
                    setConfirmation(event.target.value);
                    updateField("confirmation");
                  }}
                />
                <div className="text-sm leading-6">
                  <div className="flex items-start gap-3">
                    <input
                      id={`${id}-terms`}
                      type="checkbox"
                      className={`mt-1 size-4 shrink-0 accent-foreground ${focusStyle}`}
                      required
                      disabled={!!pending}
                      aria-invalid={errors.terms ? true : undefined}
                      aria-labelledby={`${id}-terms-label`}
                      aria-describedby={
                        errors.terms ? `${id}-terms-error` : undefined
                      }
                      checked={acceptedTerms}
                      onChange={(event) => {
                        setAcceptedTerms(event.target.checked);
                        updateField("terms");
                      }}
                    />
                    <span id={`${id}-terms-label`}>
                      <label htmlFor={`${id}-terms`}>
                        {copy.agreementLabel}{" "}
                      </label>
                      <a
                        className={`underline ${focusStyle}`}
                        href={copy.termsHref}
                      >
                        {copy.termsLabel}
                      </a>{" "}
                      {copy.termsJoinLabel}{" "}
                      <a
                        className={`underline ${focusStyle}`}
                        href={copy.privacyHref}
                      >
                        {copy.privacyLabel}
                      </a>
                    </span>
                  </div>
                  {errors.terms && (
                    <p
                      id={`${id}-terms-error`}
                      className="mt-2 text-destructive"
                    >
                      {errors.terms}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  className={primaryButton}
                  disabled={!!pending || codeUnavailable}
                >
                  {pending === "verifying"
                    ? copy.verifyingLabel
                    : copy.submitLabel}
                </button>
              </>
            )}
            {alert && (
              <div
                id={`${id}-status`}
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-destructive-border bg-destructive-surface p-4 text-sm leading-5 text-destructive"
              >
                <span aria-hidden="true" className="shrink-0">
                  <SharedIcon name="warning" variant="phosphor" />
                </span>
                {alert}
              </div>
            )}
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {copy.loginPrompt}{" "}
            <a
              className={`font-semibold text-foreground underline underline-offset-4 ${focusStyle}`}
              href={copy.loginHref}
            >
              {copy.loginLabel}
            </a>
          </p>
        </>
      )}
    </div>
  );
}

export function Component({ preview, ...props }: IComponentProps = {}) {
  const copy = { ...defaultSubjectRegistrationFormDefaultProps, ...props };

  return (
    <section
      className="w-full bg-muted px-4 py-12 sm:py-16"
      data-module="rbac"
      data-model="subject"
      data-variant={copy.variant}
      data-ds-block="rbac.subject.me-authentication-email-and-password-registration-form-default"
    >
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-5 sm:p-8">
        <RegistrationForm key={preview?.state} copy={copy} preview={preview} />
      </div>
    </section>
  );
}

export const defaultSubjectRegistrationFormDefaultProps: ISubjectRegistrationFormDefaultProps =
  {
    variant: "me-authentication-email-and-password-registration-form-default",
    title: "Create an account",
    description: "We’ll send a verification code to your email address.",
    demoNote: "Registration preview. It uses a sample code.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    sendLabel: "Send verification code",
    sendingLabel: "Sending code…",
    changeEmailLabel: "Change email address",
    confirmationTitle: "Check your email",
    sentToLabel: "We sent a code to",
    codeLabel: "Verification code",
    codeHint: "Use {code} in this preview.",
    resendLabel: "Send a new code",
    resendWaitLabel: "Send a new code in {seconds}s",
    passwordLabel: "Password",
    passwordPlaceholder: "At least 8 characters",
    confirmLabel: "Confirm password",
    confirmPlaceholder: "Repeat your password",
    showPasswordLabel: "Show",
    hidePasswordLabel: "Hide",
    termsLabel: "Terms of Service",
    privacyLabel: "Privacy Policy",
    termsHref: "/terms",
    privacyHref: "/privacy",
    agreementLabel: "I agree to the",
    termsJoinLabel: "and",
    submitLabel: "Create account",
    verifyingLabel: "Verifying code…",
    loginPrompt: "Already have an account?",
    loginLabel: "Sign in",
    loginHref: "/rbac/subject/authentication/select-method",
    invalidEmail: "Enter a valid email address.",
    incompleteCode: "Enter the six-digit code.",
    wrongCode: "This code is incorrect. Request a new code to try again.",
    expiredCode: "This code has expired. Request a new code.",
    deliveryError: "We couldn’t send the code. Try again.",
    rateLimited: "Too many requests. Wait before requesting another code.",
    shortPassword: "Use at least 8 characters.",
    passwordsDiffer: "Enter the same password in both fields.",
    agreementRequired: "Accept the terms to create an account.",
    successTitle: "Your account is ready",
    successDescription: "",
    continueLabel: "Continue",
    continueHref: "/",
  };
