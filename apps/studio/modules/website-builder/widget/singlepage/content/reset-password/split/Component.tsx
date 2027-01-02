import { AuthenticationPresentation } from "../../authentication/split/Component";
import content from "../../authentication/split/content.json";
import englishContent from "../../authentication/split/content.en.json";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  const en = props.language === "en";
  return (
    <AuthenticationPresentation
      variant="content-reset-password-split"
      asideIcon="lock-key"
      content={{
        images: (en ? englishContent : content).images,
        intro: {
          title: en ? "Choose a new password" : "Задайте новый пароль",
          paragraphs: [
            en
              ? "Enter a new password for your account."
              : "Введите новый пароль для своего аккаунта.",
          ],
        },
        aside: {
          title: "",
          paragraphs: [
            en
              ? "Return to sign in once you have reset your password."
              : "После смены пароля вернитесь на страницу входа.",
            en
              ? "[Sign in](/rbac/subject/authentication/email-and-password)"
              : "[Войти](/rbac/subject/authentication/email-and-password)",
          ],
        },
      }}
    >
      {props.children}
    </AuthenticationPresentation>
  );
}
