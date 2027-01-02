import type { ISubjectAuthenticationFormDefaultProps } from "./interface";

export const defaultSubjectAuthenticationFormDefaultProps: ISubjectAuthenticationFormDefaultProps =
  {
    title: "Welcome back",
    description: "Sign in to your account to continue",
    demoNote:
      "This is a demo. Any email and password will work. Try sarah@sps.dev, james@sps.dev, or marcus@sps.dev.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "Password",
    rememberLabel: "Remember me for 30 days",
    forgotLabel: "Forgot password?",
    forgotHref:
      "/rbac/subject/authentication/email-and-password/forgot-password",
    submitLabel: "Sign in",
    submitHref: "/rbac/subjects/settings",
    registerPrompt: "Don't have an account?",
    registerLabel: "Sign up for free",
    registerHref:
      "/rbac/subject/authentication/email-and-password/registration",
  };
