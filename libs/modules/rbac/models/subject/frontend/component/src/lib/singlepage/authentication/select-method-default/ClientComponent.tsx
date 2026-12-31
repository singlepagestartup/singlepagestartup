"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button } from "@sps/shared-ui-shadcn";
import { cn, getLocalizedHref } from "@sps/shared-frontend-client-utils";
import { userStories } from "@sps/shared-configuration";
import { IComponentPropsExtended } from "./interface";
import { Component as EmailForm } from "../email-and-password/form-default";
import { Component as AuthenticationEthereumVirtualMachineDefault } from "../ethereum-virtual-machine-default";

const oauthErrors: Record<string, string> = {
  oauth_provider_error: "OAuth provider returned an error.",
  invalid_oauth_callback: "OAuth callback is invalid.",
  invalid_oauth_state: "OAuth state is invalid.",
  invalid_oauth_state_type: "OAuth state type is invalid.",
  invalid_oauth_state_provider: "OAuth provider mismatch.",
  invalid_oauth_state_flow: "OAuth flow is invalid.",
  oauth_state_consumed: "OAuth state is already consumed.",
  oauth_state_expired: "OAuth state is expired.",
  oauth_profile_failed: "Unable to read OAuth profile.",
  oauth_link_requires_subject: "OAuth link flow requires authenticated user.",
  oauth_link_requires_verification:
    "Verify your current email in Settings before connecting Google.",
  oauth_identity_already_linked: "OAuth identity is already linked.",
  oauth_target_subject_not_found: "OAuth target subject not found.",
  unsupported_provider: "OAuth provider is not supported.",
};

function getOAuthErrorText(errorCode?: string | null) {
  if (!errorCode) {
    return "";
  }

  return oauthErrors[errorCode] || `OAuth error: ${errorCode}`;
}

export function Component(props: IComponentPropsExtended) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const processedExchangeRef = useRef<string | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const ru =
    props.language === "ru" || (!props.language && pathname.startsWith("/ru/"));
  const [localError, setLocalError] = useState("");
  const oauthError = searchParams.get("oauthError");
  const existingAccount =
    oauthError === "oauth_existing_account" ||
    oauthError === "oauth_identity_already_linked";
  const oauthCode = searchParams.get("code");
  // The callback marks the landing URL with the provider and hands the code
  // over as an HttpOnly cookie. `code` is only in the query while a project
  // keeps RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY on.
  const oauthExchangeMarker = searchParams.get("oauthExchange");
  const oauthExchangeKey = oauthCode || oauthExchangeMarker;

  const oauthStart = api.authenticationOAuthStart({});
  const oauthExchange = api.authenticationOAuthExchange({
    mute: true,
  });
  const oauthExchangeMutate = oauthExchange.mutate;

  useEffect(() => {
    if (
      !oauthExchangeKey ||
      processedExchangeRef.current === oauthExchangeKey
    ) {
      return;
    }

    processedExchangeRef.current = oauthExchangeKey;

    oauthExchangeMutate(oauthCode ? { data: { code: oauthCode } } : {});
  }, [oauthExchangeKey, oauthCode, oauthExchangeMutate]);

  useEffect(() => {
    if (!oauthExchange.isSuccess) {
      return;
    }

    router.replace(userStories.subjectAuthentication.redirect.success);
  }, [oauthExchange.isSuccess, router]);

  useEffect(() => {
    if (!oauthExchange.isError) {
      return;
    }

    setLocalError("OAuth exchange failed. Please try again.");
  }, [oauthExchange.isError]);

  async function loginWithGoogle() {
    setLocalError("");

    try {
      const res = await oauthStart.mutateAsync({
        provider: "google",
        data: {
          flow: "signin",
          redirectTo: "/rbac/subject/authentication/select-method",
        },
      });

      if (typeof window !== "undefined") {
        window.location.href = res.authorizationUrl;
      }
    } catch {
      setLocalError("Unable to start OAuth login. Please try again.");
    }
  }

  const errorText = getOAuthErrorText(oauthError) || localError;

  const pending = oauthStart.isPending || oauthExchange.isPending;
  return (
    <div
      data-variant={props.variant}
      className={cn("min-w-0 w-full", props.className)}
    >
      <EmailForm
        language={props.language}
        isServer={false}
        variant="authentication-email-and-password-form-default"
        mode="authentication"
        alternativeMethods={
          <div className="mt-5 grid gap-4">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {ru ? "или" : "or"}
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button
                className="h-auto min-h-11 rounded-xl border-border px-2 whitespace-normal"
                variant="outline"
                type="button"
                disabled={pending}
                onClick={loginWithGoogle}
              >
                Google
              </Button>
              <Button
                className="h-auto min-h-11 rounded-xl border-border px-2 whitespace-normal"
                variant="outline"
                type="button"
                disabled={pending}
                aria-expanded={walletOpen}
                onClick={() => setWalletOpen(!walletOpen)}
              >
                {ru ? "Кошелёк EVM" : "EVM wallet"}
              </Button>
            </div>
            {walletOpen && (
              <AuthenticationEthereumVirtualMachineDefault
                language={props.language}
                isServer={false}
                variant="authentication-ethereum-virtual-machine-default"
              />
            )}
            {oauthExchange.isPending ? (
              <div role="status" className="text-sm text-muted-foreground">
                {ru
                  ? "Выполняется вход через Google…"
                  : "Completing OAuth login…"}
              </div>
            ) : null}

            {existingAccount ? (
              <div role="alert" className="space-y-2 text-sm text-foreground">
                <p>
                  {props.language === "ru"
                    ? "Для этого адреса уже есть аккаунт. Войдите существующим способом, затем подключите Google в разделе «Способы входа»."
                    : "This email already belongs to an account. Sign in with your existing method, then connect Google in Sign-in methods."}
                </p>
                <Link
                  className="underline underline-offset-4"
                  href={getLocalizedHref(
                    pathname,
                    "/rbac/subject/authentication/email-and-password/forgot-password",
                  )}
                >
                  {props.language === "ru"
                    ? "Восстановить доступ"
                    : "Recover access"}
                </Link>
              </div>
            ) : errorText ? (
              <div role="alert" className="text-sm text-destructive">
                {errorText}{" "}
                <Link
                  className="underline"
                  href={getLocalizedHref(
                    pathname,
                    "/rbac/subject/authentication/select-method",
                  )}
                >
                  {ru ? "Вернуться ко входу" : "Back to login"}
                </Link>
              </div>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
