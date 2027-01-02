import type { IComponentProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { AuthenticationPage } from "./AuthenticationPage";

export function RbacSubjectAuthenticationSelectMethod({
  variant = "rbac-module-subject-me-authentication-select-method",
  language = "ru",
  copy,
}: IComponentProps = {}) {
  return (
    <AuthenticationPage
      variant={variant}
      language={language}
      path={"/rbac/subject/authentication/select-method"}
    >
      <RbacModuleWidget
        variant="subject-me-authentication-select-method-split"
        language={language}
        copy={copy}
      />
    </AuthenticationPage>
  );
}
