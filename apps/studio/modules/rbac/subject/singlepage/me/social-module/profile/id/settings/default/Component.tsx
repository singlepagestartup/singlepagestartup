import type { IComponentProps } from "./interface";
import { SubjectMeProfileInformation as ClientComponent } from "./ClientComponent";
import { defaultSubjectMeProfileInformationProps } from "./fixtures";

export type { SubjectMeProfileInformationProps } from "./interface";

export { defaultSubjectMeProfileInformationProps } from "./fixtures";

export function SubjectMeProfileInformation(props?: IComponentProps) {
  const viewProps = { ...defaultSubjectMeProfileInformationProps, ...props };
  return (
    <ClientComponent
      variant={props?.variant}
      language={viewProps.language}
      title={viewProps.title}
      description={viewProps.description}
      user={props?.user}
      subjectId={props?.subjectId}
      profileId={props?.profileId}
      bio={props?.bio}
      saveLabel={viewProps.saveLabel}
      profile={props?.profile}
      profiles={viewProps.profiles}
      saveError={props?.saveError}
    />
  );
}
