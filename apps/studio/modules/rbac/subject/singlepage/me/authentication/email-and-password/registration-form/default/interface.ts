export const variant =
  "me-authentication-email-and-password-registration-form-default";

export type TRegistrationPreviewState =
  | "email"
  | "code"
  | "delivery-error"
  | "rate-limited"
  | "expired"
  | "invalid-code"
  | "complete";

export interface IRegistrationPreview {
  state?: TRegistrationPreviewState;
  responseTimeMs?: number;
}

export interface ISubjectRegistrationFormDefaultProps {
  variant?: typeof variant;
  title: string;
  description: string;
  demoNote: string;
  emailLabel: string;
  emailPlaceholder: string;
  sendLabel: string;
  sendingLabel: string;
  changeEmailLabel: string;
  confirmationTitle: string;
  sentToLabel: string;
  codeLabel: string;
  codeHint: string;
  resendLabel: string;
  resendWaitLabel: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  confirmLabel: string;
  confirmPlaceholder: string;
  showPasswordLabel: string;
  hidePasswordLabel: string;
  termsLabel: string;
  privacyLabel: string;
  termsHref: string;
  privacyHref: string;
  agreementLabel: string;
  termsJoinLabel: string;
  submitLabel: string;
  verifyingLabel: string;
  loginPrompt: string;
  loginLabel: string;
  loginHref: string;
  invalidEmail: string;
  incompleteCode: string;
  wrongCode: string;
  expiredCode: string;
  deliveryError: string;
  rateLimited: string;
  shortPassword: string;
  passwordsDiffer: string;
  agreementRequired: string;
  successTitle: string;
  successDescription: string;
  continueLabel: string;
  continueHref: string;
}

export interface IComponentProps extends Partial<ISubjectRegistrationFormDefaultProps> {
  preview?: IRegistrationPreview;
}

export interface IComponentPropsExtended extends IComponentProps {}
