import type { IComponentProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { AuthenticationPage } from "../rbac-module-subject-me-authentication-select-method/AuthenticationPage";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";

const signIn = "/rbac/subject/authentication/email-and-password";
const request = signIn + "/forgot-password";
const reset = signIn + "/reset-password";

export function RbacSubjectAuthenticationResetPassword({
  variant = "rbac-module-subject-me-authentication-reset-password",
  language = "ru",
  mode = "reset",
  missingLink,
  sent,
}: IComponentProps = {}) {
  const en = language === "en";
  const backLabel = en ? "Back to sign in" : "Вернуться ко входу";
  return (
    <AuthenticationPage
      variant={variant}
      language={language}
      path={mode === "request" ? request : reset}
    >
      {mode === "request" ? (
        <WebsiteBuilderModuleWidget
          variant="content-forgot-password-split"
          language={language}
        >
          <RbacModuleSubject
            variant="me-authentication-email-and-password-forgot-password-form-default"
            language={language}
            sent={sent}
            title={en ? "Reset your password" : "Восстановить пароль"}
            description={
              en
                ? "Enter the email you used to register. This preview won’t send an email."
                : "Укажите почту, с которой вы зарегистрировались. В примере письмо не отправляется."
            }
            emailLabel={en ? "Email address" : "Электронная почта"}
            submitLabel={en ? "Send reset link" : "Отправить ссылку"}
            backLabel={backLabel}
            backHref={signIn}
            resetHref={reset}
            sentTitle={en ? "Check your inbox" : "Проверьте почту"}
            sentDescription={
              en
                ? "If this email is registered, we will send a link to"
                : "Если аккаунт существует, мы отправим ссылку на"
            }
          />
        </WebsiteBuilderModuleWidget>
      ) : (
        <WebsiteBuilderModuleWidget
          variant="content-reset-password-split"
          language={language}
        >
          <RbacModuleSubject
            variant="me-authentication-email-and-password-reset-password-form-default"
            language={language}
            missingLink={missingLink}
            requestHref={request}
            title={en ? "Choose a new password" : "Задайте новый пароль"}
            description={
              en
                ? "Use at least eight characters. Only enter sample data here."
                : "Используйте не менее восьми символов. В примере вводите только вымышленный пароль."
            }
            passwordLabel={en ? "Password" : "Пароль"}
            passwordPlaceholder=""
            confirmPasswordLabel={en ? "Confirm password" : "Повторите пароль"}
            confirmPasswordPlaceholder=""
            submitLabel={en ? "Save password" : "Сохранить пароль"}
            backLabel={backLabel}
            backHref={signIn}
          />
        </WebsiteBuilderModuleWidget>
      )}
    </AuthenticationPage>
  );
}
