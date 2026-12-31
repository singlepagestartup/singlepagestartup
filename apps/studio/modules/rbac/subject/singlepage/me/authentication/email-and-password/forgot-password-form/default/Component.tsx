import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
export type { ISubjectForgotPasswordFormDefaultProps } from "./interface";
export { defaultSubjectForgotPasswordFormDefaultProps } from "./fixtures";
export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      key={String(props.sent)}
      variant={props.variant}
      language={props.language}
      title={props.title}
      description={props.description}
      emailLabel={props.emailLabel}
      emailPlaceholder={props.emailPlaceholder}
      submitLabel={props.submitLabel}
      backLabel={props.backLabel}
      backHref={props.backHref}
      backStoryHref={props.backStoryHref}
      sent={props.sent}
      sentTitle={props.sentTitle}
      sentDescription={props.sentDescription}
      sentEmail={props.sentEmail}
      resetHref={props.resetHref}
    />
  );
}
