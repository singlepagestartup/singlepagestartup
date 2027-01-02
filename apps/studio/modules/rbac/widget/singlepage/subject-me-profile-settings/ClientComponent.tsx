"use client";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as Subject } from "../../../subject";
import { useStudioAccount } from "../../../subject/singlepage/me/account/Account";

import { variant, type IComponentProps } from "./interface";
export type { SubjectMeProfileSettingsProps } from "./interface";

export function SubjectMeProfileSettings({
  initialSection = "profile",
  profileId,
  language = "ru",
}: IComponentProps = {}) {
  const session = useStudioAccount();
  const [signedOut, setSignedOut] = useState(false);
  const en = language === "en";
  return (
    <section
      className="w-full bg-muted font-default text-foreground"
      data-ds-block="rbac.widget.subject-me-profile-settings"
      data-ds-imports="rbac.subject.me-social-module-profile-id-settings rbac.subject.me-identity-find-information"
      data-ds-layer="singlepage"
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={en ? "Account" : "Аккаунт"}
        action={
          !signedOut && (
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted active:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              type="button"
              onClick={() => {
                session.signOut();
                setSignedOut(true);
              }}
            >
              <LogOut
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {en ? "Sign out" : "Выйти"}
            </button>
          )
        }
      >
        {signedOut ? (
          <p
            role="status"
            className="rounded-2xl border border-border bg-card p-5"
          >
            {en ? "You signed out." : "Вы вышли из аккаунта."}{" "}
            <a
              className="underline"
              href="/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method--default"
              target="_top"
            >
              {en ? "Sign in again" : "Войти снова"}
            </a>
          </p>
        ) : initialSection === "profile" ? (
          <Subject
            variant="me-social-module-profile-id-settings"
            profileId={profileId ?? session.account.profile?.id}
            language={language}
            title={en ? "Profile" : "Профиль"}
            description=""
            saveLabel={en ? "Save profile" : "Сохранить профиль"}
          />
        ) : initialSection === "sign-in" ? (
          <Subject
            variant="me-identity-find-information"
            language={language}
            title={en ? "Sign-in methods" : "Способы входа"}
            description={
              en
                ? "Manage the ways you sign in to your account."
                : "Выберите, как входить в аккаунт."
            }
          />
        ) : (
          <Subject variant="me-privacy" language={language} />
        )}
      </WebsiteBuilderModuleWidget>
    </section>
  );
}
