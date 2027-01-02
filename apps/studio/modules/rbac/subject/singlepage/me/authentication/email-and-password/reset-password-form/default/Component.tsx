import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { defaultSubjectResetPasswordFormDefaultProps } from "./fixtures";

export type { ISubjectResetPasswordFormDefaultProps } from "./interface";

export { defaultSubjectResetPasswordFormDefaultProps } from "./fixtures";

export function Component(props?: IComponentProps) {
  const viewProps = {
    ...defaultSubjectResetPasswordFormDefaultProps,
    ...props,
  };
  return (
    <ClientComponent
      variant={viewProps.variant}
      language={viewProps.language}
      missingLink={viewProps.missingLink}
      requestHref={viewProps.requestHref}
      title={viewProps.title}
      description={viewProps.description}
      passwordLabel={viewProps.passwordLabel}
      passwordPlaceholder={viewProps.passwordPlaceholder}
      submitLabel={viewProps.submitLabel}
      confirmPasswordLabel={viewProps.confirmPasswordLabel}
      confirmPasswordPlaceholder={viewProps.confirmPasswordPlaceholder}
      backLabel={viewProps.backLabel}
      backHref={viewProps.backHref}
      backStoryHref={viewProps.backStoryHref}
    />
  );
}
