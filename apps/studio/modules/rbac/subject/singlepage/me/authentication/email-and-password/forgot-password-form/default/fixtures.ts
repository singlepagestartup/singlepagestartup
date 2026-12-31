import type { ISubjectForgotPasswordFormDefaultProps } from "./interface";
export const defaultSubjectForgotPasswordFormDefaultProps: ISubjectForgotPasswordFormDefaultProps =
  {
    title: "Forgot password?",
    description: "Enter your email and we will send you a reset link",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    submitLabel: "Send Reset Link",
    backLabel: "Back to Sign in",
    backHref: "/rbac/subject/authentication/select-method",
    sent: false,
    sentTitle: "Check your inbox",
    sentDescription:
      "If there is an account for this email, we will send a link to",
    sentEmail: "sarah@sps.dev",
  };
