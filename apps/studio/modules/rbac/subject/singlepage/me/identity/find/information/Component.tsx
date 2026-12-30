import type { IComponentProps } from "./interface";
import { SubjectMeIdentityFindInformation as ClientComponent } from "./ClientComponent";
import { defaultSubjectMeIdentityFindInformationProps } from "./fixtures";

export type { SubjectMeIdentityFindInformationProps } from "./interface";

export { defaultSubjectMeIdentityFindInformationProps } from "./fixtures";

export function SubjectMeIdentityFindInformation(props: IComponentProps = {}) {
  const viewProps = {
    ...defaultSubjectMeIdentityFindInformationProps,
    ...props,
  };
  return (
    <ClientComponent
      variant={viewProps.variant}
      language={viewProps.language}
      title={viewProps.title}
      description={viewProps.description}
      emptyLabel={viewProps.emptyLabel}
      identities={props.identities}
    />
  );
}
