"use client";

import type { IComponentProps } from "./interface";
export type { ILoginPageProps } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { AuthenticationPage } from "../rbac-module-subject-me-authentication-select-method/AuthenticationPage";

export function Component({
  variant = "rbac-module-subject-me-authentication-select-method-split",
  language = "ru",
  copy,
}: IComponentProps = {}) {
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
