import type { IComponentProps } from "./interface";
import { SocialThreadListDefault as ClientComponent } from "./ClientComponent";
import { defaultSocialThreadListDefaultProps } from "./fixtures";

export type {
  SocialThreadListDefaultProps,
  SocialPreviewProfile,
} from "./interface";

export {
  defaultSocialThreadListDefaultProps,
  defaultSocialProfiles,
} from "./fixtures";

export function SocialThreadListDefault(props?: IComponentProps) {
  const viewProps = { ...defaultSocialThreadListDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      title={viewProps.title}
      description={viewProps.description}
      threads={viewProps.threads}
      selectedId={viewProps.selectedId}
      onSelectThread={viewProps.onSelectThread}
      onOpenSettings={viewProps.onOpenSettings}
      chatImage={viewProps.chatImage}
    />
  );
}
