import type { IComponentProps } from "./interface";
import { SubjectMeProfileSettings as ClientComponent } from "./ClientComponent";

export type { SubjectMeProfileSettingsProps } from "./interface";

export { defaultSubjectMeProfileSettingsProps } from "./fixtures";

export function SubjectMeProfileSettings(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      profileId={props.profileId}
      language={props.language}
      resolveLink={props.resolveLink}
      initialSection={props.initialSection}
    />
  );
}
