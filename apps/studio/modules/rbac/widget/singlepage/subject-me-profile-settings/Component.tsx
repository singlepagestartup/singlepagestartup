import type { IComponentProps } from "./interface";
import { SubjectMeProfileSettings as ClientComponent } from "./ClientComponent";

export type { SubjectMeProfileSettingsProps } from "./interface";

export { defaultSubjectMeProfileSettingsProps } from "./fixtures";

export function SubjectMeProfileSettings(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      copy={props.copy}
      showTokens={props.showTokens}
      profileId={props.profileId}
      initialSection={props.initialSection}
    />
  );
}
