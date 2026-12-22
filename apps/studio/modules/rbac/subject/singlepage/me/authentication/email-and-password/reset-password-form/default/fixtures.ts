import type { ISubjectResetPasswordFormDefaultProps } from "./interface";

export const defaultSubjectResetPasswordFormDefaultProps: ISubjectResetPasswordFormDefaultProps =
  {
    title: "Reset password",
    description: "Enter a new password and confirm it to continue",
    passwordLabel: "New password",
    passwordPlaceholder: "Create a new password",
    confirmPasswordLabel: "Confirm password",
    confirmPasswordPlaceholder: "Repeat your new password",
    submitLabel: "Update Password",
    backLabel: "Back to Sign in",
    backHref: "/rbac/subject/authentication/select-method",
  };
