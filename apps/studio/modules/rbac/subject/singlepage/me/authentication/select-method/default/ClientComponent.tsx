"use client";
import { useState } from "react";
import {
  Component as EmailAndPasswordAuthenticationForm,
  type ILoginCopy,
} from "../../email-and-password/authentication-form/card";
import { Button } from "../../email-and-password/authentication-form/card/ClientComponent";
import { Component as EthereumVirtualMachine } from "../../ethereum-virtual-machine/default";
import { Component as OAuthAuthorization } from "../../oauth/authorization/default";
import { studioAccount } from "../../../account/fixture";
import { useStudioAccount } from "../../../account/Account";
import type {
  IComponentProps,
  IAccountRecovery,
  TAuthenticationMethod,
} from "./interface";
export type { TAuthenticationMethod, ISelectMethodProps } from "./interface";

export function Component({
  variant = "me-authentication-select-method-default",
  language,
  initialMethod,
  recovery,
  onSuccess,
}: IComponentProps = {}) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      className="mx-auto w-full max-w-lg"
    >
      <Methods
        language={language}
        initialMethod={initialMethod}
        recovery={recovery}
        onSuccess={onSuccess}
      />
    </div>
  );
}

export function Methods({
  language = "ru",
  initialMethod = "email-and-password",
  recovery,
  onSuccess,
  copy,
}: Omit<IComponentProps, "variant"> & { copy?: ILoginCopy }) {
  const en = language === "en";
  const [method, setMethod] = useState<TAuthenticationMethod>(
    recovery?.method === "google" ? "oauth" : initialMethod,
  );
  const [recovered, setRecovered] = useState(false);
  const { account, signIn } = useStudioAccount();
  const email = recovery?.email ?? account.email ?? studioAccount.email;
  function complete(value: string) {
    setRecovered(true);
    onSuccess?.(value);
  }
  function confirmProvider() {
    signIn(email);
    complete(email);
  }
  function cancel() {
    setMethod("email-and-password");
  }
  return (
    <>
      {recovery && <RecoveryNotice recovery={recovery} recovered={recovered} />}
      {recovered && recovery ? null : recovered &&
        method !== "email-and-password" ? (
        <div className="grid gap-4 rounded-2xl border border-border bg-card p-5">
          <p role="status" className="break-words text-sm">
            {en ? "Signed in as" : "Вы вошли как"} {email}
          </p>
          <a
            href="/rbac/subjects/settings"
            className="w-fit rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:brightness-95"
          >
            {en ? "Open account" : "Открыть аккаунт"}
          </a>
        </div>
      ) : (
        <EmailAndPasswordAuthenticationForm
          language={language}
          copy={copy}
          onSuccess={(value) => {
            setMethod("email-and-password");
            complete(value);
          }}
          alternatives={
            <div className="mt-5 grid min-w-0 gap-4">
              <div
                aria-hidden
                className="flex items-center gap-3 text-xs text-muted-foreground"
              >
                <span className="h-px flex-1 bg-border" />
                {en ? "or" : "или"}
                <span className="h-px flex-1 bg-border" />
              </div>
              <div
                role="group"
                aria-label={
                  en ? "Other sign-in methods" : "Другие способы входа"
                }
                className="grid grid-cols-2 gap-3"
              >
                <Button
                  variant="secondary"
                  className="px-2 whitespace-normal"
                  aria-expanded={method === "oauth"}
                  onClick={() =>
                    setMethod(
                      method === "oauth" ? "email-and-password" : "oauth",
                    )
                  }
                >
                  Google
                </Button>
                <Button
                  variant="secondary"
                  className="px-2 whitespace-normal"
                  aria-expanded={method === "ethereum-virtual-machine"}
                  onClick={() =>
                    setMethod(
                      method === "ethereum-virtual-machine"
                        ? "email-and-password"
                        : "ethereum-virtual-machine",
                    )
                  }
                >
                  {en ? "EVM wallet" : "Кошелёк EVM"}
                </Button>
              </div>
              {method === "oauth" ? (
                <OAuthAuthorization
                  language={language}
                  accountEmail={email}
                  onSuccess={confirmProvider}
                  initialState="authorize"
                  onCancel={cancel}
                />
              ) : method === "ethereum-virtual-machine" ? (
                <EthereumVirtualMachine
                  language={language}
                  onSuccess={confirmProvider}
                  onCancel={cancel}
                />
              ) : null}
            </div>
          }
        />
      )}
    </>
  );
}
interface IRecoveryNoticeProps {
  recovery: IAccountRecovery;
  recovered: boolean;
}

export function RecoveryNotice({ recovery, recovered }: IRecoveryNoticeProps) {
  const google = recovery.method === "google";
  return (
    <section
      className="mx-auto my-6 grid w-[calc(100%-2rem)] max-w-xl gap-3 rounded-xl border border-border bg-card p-4 text-foreground sm:p-5"
      aria-label="Продолжение привязки"
    >
      <p role="status" className="text-sm leading-6">
        {recovered
          ? "Вы вошли в существующий аккаунт. Продолжите подключение в разделе «Способы входа»."
          : google
            ? "У вас уже есть аккаунт с этим адресом. Войдите через Google и добавьте пароль в настройках."
            : "У вас уже есть аккаунт с этим адресом. Войдите с паролем и подключите Google в настройках."}
      </p>
      <a
        className="w-fit rounded-md text-sm font-semibold underline underline-offset-4 focus-visible:outline-2"
        href={
          recovered
            ? (recovery.returnHref ?? "/rbac/subjects/settings")
            : (recovery.recoveryHref ??
              (google
                ? "https://accounts.google.com/signin/recovery"
                : "/rbac/subject/authentication/email-and-password/forgot-password"))
        }
      >
        {recovered ? "Вернуться к настройкам" : "Восстановить доступ"}
      </a>
    </section>
  );
}
