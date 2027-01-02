import { Component as SharedIcon } from "../../../../../../../../shared/icon";
import { RegistrationForm } from "../default/Component";
import englishCopy from "./content.en.json";
import type { IComponentProps } from "./interface";
import defaultCopy from "./content.json";

export function Component({
  variant = "me-authentication-email-and-password-registration-form-card",
  language,
  copy = language === "en" ? englishCopy : defaultCopy,
  preview,
}: IComponentProps = {}) {
  const labels = { ...defaultCopy.labels, ...copy.labels };

  return (
    <section
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      className="min-w-0 rounded-2xl border border-border bg-card p-5 @[640px]:p-6"
    >
      <RegistrationForm
        key={preview?.state}
        preview={preview}
        headingIcon={
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
            <SharedIcon name="user-plus" variant="phosphor" />
          </span>
        }
        copy={{
          title: copy.title,
          description: copy.description.join(" "),
          demoNote: labels["demo-note"],
          emailLabel: labels["email-label"],
          emailPlaceholder: labels["email-placeholder"],
          sendLabel: labels["send-label"],
          sendingLabel: labels["sending-label"],
          changeEmailLabel: labels["change-email-label"],
          confirmationTitle: labels["confirmation-title"],
          sentToLabel: labels["sent-to-label"],
          codeLabel: labels["code-label"],
          codeHint: labels["code-hint"],
          resendLabel: labels["resend-label"],
          resendWaitLabel: labels["resend-wait-label"],
          passwordLabel: labels["password-label"],
          passwordPlaceholder: labels["password-placeholder"],
          confirmLabel: labels["repeat-password-label"],
          confirmPlaceholder: "",
          showPasswordLabel: labels["show-password-label"],
          hidePasswordLabel: labels["hide-password-label"],
          termsLabel: labels["terms-label"],
          privacyLabel: labels["privacy-label"],
          termsHref: labels["terms-href"],
          privacyHref: labels["privacy-href"],
          agreementLabel: labels["agreement-label"],
          termsJoinLabel: labels["terms-join-label"],
          submitLabel: labels.submit,
          verifyingLabel: labels["verifying-label"],
          loginPrompt: labels["existing-account"],
          loginLabel: labels["sign-in-label"],
          loginHref: labels["sign-in-href"],
          invalidEmail: labels["email-error"],
          incompleteCode: labels["incomplete-code"],
          wrongCode: labels["wrong-code"],
          expiredCode: labels["expired-code"],
          deliveryError: labels["delivery-error"],
          rateLimited: labels["rate-limited"],
          shortPassword: labels["password-error"],
          passwordsDiffer: labels["repeat-password-error"],
          agreementRequired: labels["agreement-error"],
          successTitle: labels["success-message"],
          successDescription: copy.successDescription.join(" "),
          continueLabel: labels["continue-label"],
          continueHref: labels["continue-href"],
        }}
      />
    </section>
  );
}
