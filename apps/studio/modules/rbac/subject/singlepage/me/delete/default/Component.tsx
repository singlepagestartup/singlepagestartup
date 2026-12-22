import type { IComponentProps } from "./interface";
import { SubjectMeDelete as ClientComponent } from "./ClientComponent";
import { defaultSubjectMeDeleteProps } from "./fixtures";

export type { SubjectMeDeleteProps } from "./interface";

export { defaultSubjectMeDeleteProps } from "./fixtures";

export function SubjectMeDelete(props?: IComponentProps) {
  const viewProps = { ...defaultSubjectMeDeleteProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      title={viewProps.title}
      description={viewProps.description}
      actionLabel={viewProps.actionLabel}
      subject={viewProps.subject}
    />
  );
}
