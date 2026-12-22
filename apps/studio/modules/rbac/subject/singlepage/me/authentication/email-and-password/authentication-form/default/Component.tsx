import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { defaultSubjectAuthenticationFormDefaultProps } from "./fixtures";

export type { ISubjectAuthenticationFormDefaultProps } from "./interface";

export { defaultSubjectAuthenticationFormDefaultProps } from "./fixtures";

export function Component(props?: IComponentProps) {
  const viewProps = {
    ...defaultSubjectAuthenticationFormDefaultProps,
    ...props,
  };
  return (
    <ClientComponent
      variant={viewProps.variant}
      title={viewProps.title}
      description={viewProps.description}
      onSuccess={viewProps.onSuccess}
      methodSelector={viewProps.methodSelector}
      methodContent={viewProps.methodContent}
      showEmailFields={viewProps.showEmailFields}
      emailPanelProps={viewProps.emailPanelProps}
      demoNote={viewProps.demoNote}
      emailLabel={viewProps.emailLabel}
      emailPlaceholder={viewProps.emailPlaceholder}
      passwordLabel={viewProps.passwordLabel}
      passwordPlaceholder={viewProps.passwordPlaceholder}
      rememberLabel={viewProps.rememberLabel}
      forgotLabel={viewProps.forgotLabel}
      forgotHref={viewProps.forgotHref}
      forgotStoryHref={viewProps.forgotStoryHref}
      submitLabel={viewProps.submitLabel}
      submitHref={viewProps.submitHref}
      submitStoryHref={viewProps.submitStoryHref}
      registerPrompt={viewProps.registerPrompt}
      registerLabel={viewProps.registerLabel}
      registerHref={viewProps.registerHref}
      registerStoryHref={viewProps.registerStoryHref}
    />
  );
}
