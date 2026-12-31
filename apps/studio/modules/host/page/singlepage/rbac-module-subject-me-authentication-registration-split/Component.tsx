import type { IComponentProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { AuthenticationPage } from "../rbac-module-subject-me-authentication-select-method/AuthenticationPage";

export function Component({
  variant = "rbac-module-subject-me-authentication-registration-split",
  language = "ru",
}: IComponentProps = {}) {
  return (
    <AuthenticationPage
      variant={variant}
      language={language}
      path={"/rbac/subject/authentication/email-and-password/registration"}
    >
      <RbacModuleWidget
        variant="subject-me-authentication-registration-split"
        language={language}
      />
    </AuthenticationPage>
  );
}
