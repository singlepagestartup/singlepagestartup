import type { IComponentProps } from "./interface";
import { SocialMessageBubbleDefault as ClientComponent } from "./ClientComponent";
import { defaultSocialMessageBubbleDefaultProps } from "./fixtures";

export type { SocialMessageBubbleDefaultProps } from "./interface";

export { defaultSocialMessageBubbleDefaultProps } from "./fixtures";

export function SocialMessageBubbleDefault(props?: IComponentProps) {
  const viewProps = { ...defaultSocialMessageBubbleDefaultProps, ...props };
  return (
    <ClientComponent
      id={props?.id ?? (props?.body === undefined ? viewProps.id : undefined)}
      variant={viewProps.variant}
      author={viewProps.author}
      role={viewProps.role}
      body={viewProps.body}
      time={viewProps.time}
      side={viewProps.side}
      display={viewProps.display}
      attachments={
        props && !("attachments" in props) ? [] : viewProps.attachments
      }
      onPreviewAttachment={viewProps.onPreviewAttachment}
      reactions={props && !("reactions" in props) ? [] : viewProps.reactions}
      reactionOptions={viewProps.reactionOptions}
    />
  );
}
