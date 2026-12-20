import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { defaultSubjectRegistrationFormDefaultProps } from "./fixtures";

export type { ISubjectRegistrationFormDefaultProps } from "./interface";

export { defaultSubjectRegistrationFormDefaultProps } from "./fixtures";

export { RegistrationForm } from "./ClientComponent";

export function Component(props: IComponentProps = {}) {
  const viewProps = { ...defaultSubjectRegistrationFormDefaultProps, ...props };
  return (
    <ClientComponent
      preview={viewProps.preview}
      variant={viewProps.variant}
      title={viewProps.title}
      description={viewProps.description}
      demoNote={viewProps.demoNote}
      emailLabel={viewProps.emailLabel}
      emailPlaceholder={viewProps.emailPlaceholder}
      sendLabel={viewProps.sendLabel}
      sendingLabel={viewProps.sendingLabel}
      changeEmailLabel={viewProps.changeEmailLabel}
      confirmationTitle={viewProps.confirmationTitle}
      sentToLabel={viewProps.sentToLabel}
      codeLabel={viewProps.codeLabel}
      codeHint={viewProps.codeHint}
      resendLabel={viewProps.resendLabel}
      resendWaitLabel={viewProps.resendWaitLabel}
      passwordLabel={viewProps.passwordLabel}
      passwordPlaceholder={viewProps.passwordPlaceholder}
      confirmLabel={viewProps.confirmLabel}
      confirmPlaceholder={viewProps.confirmPlaceholder}
      showPasswordLabel={viewProps.showPasswordLabel}
      hidePasswordLabel={viewProps.hidePasswordLabel}
      termsLabel={viewProps.termsLabel}
      privacyLabel={viewProps.privacyLabel}
      termsHref={viewProps.termsHref}
      privacyHref={viewProps.privacyHref}
      agreementLabel={viewProps.agreementLabel}
      termsJoinLabel={viewProps.termsJoinLabel}
      submitLabel={viewProps.submitLabel}
      verifyingLabel={viewProps.verifyingLabel}
      loginPrompt={viewProps.loginPrompt}
      loginLabel={viewProps.loginLabel}
      loginHref={viewProps.loginHref}
      invalidEmail={viewProps.invalidEmail}
      incompleteCode={viewProps.incompleteCode}
      wrongCode={viewProps.wrongCode}
      expiredCode={viewProps.expiredCode}
      deliveryError={viewProps.deliveryError}
      rateLimited={viewProps.rateLimited}
      shortPassword={viewProps.shortPassword}
      passwordsDiffer={viewProps.passwordsDiffer}
      agreementRequired={viewProps.agreementRequired}
      successTitle={viewProps.successTitle}
      successDescription={viewProps.successDescription}
      continueLabel={viewProps.continueLabel}
      continueHref={viewProps.continueHref}
    />
  );
}
