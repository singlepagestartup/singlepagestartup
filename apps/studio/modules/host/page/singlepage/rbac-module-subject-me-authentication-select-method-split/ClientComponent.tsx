"use client";

import { Component as Home } from "../framework";
import type { IComponentProps } from "./interface";
export type { ILoginPageProps } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { AuthenticationPage } from "../rbac-module-subject-me-authentication-select-method/AuthenticationPage";

export function Component({
  variant = "rbac-module-subject-me-authentication-select-method-split",
  language = "ru",
  copy,
  loggedOut,
}: IComponentProps = {}) {
  if (loggedOut)
    return (
      <div
        data-module="host"
        data-model="page"
        data-variant={variant}
        lang={language}
        data-ds-route="/rbac/subject/authentication/logout"
        data-redirect-to="/"
      >
        <Home variant="framework" />
      </div>
    );
  return (
    <AuthenticationPage
      variant={variant}
      language={language}
      path="/rbac/subject/authentication/email-and-password"
    >
      <RbacModuleWidget
        variant="subject-me-authentication-select-method-split"
        language={language}
        copy={copy}
        emailOnly
      />
    </AuthenticationPage>
  );
}
