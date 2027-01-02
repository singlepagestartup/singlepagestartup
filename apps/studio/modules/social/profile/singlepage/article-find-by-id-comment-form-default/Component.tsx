import type { IComponentProps } from "./interface";
import { ProfileArticleFindByIdCommentFormDefault as ClientComponent } from "./ClientComponent";
import { defaultProfileArticleFindByIdCommentFormDefaultProps } from "./fixtures";

export type { ProfileArticleFindByIdCommentFormDefaultProps } from "./interface";

export { defaultProfileArticleFindByIdCommentFormDefaultProps } from "./fixtures";

export function ProfileArticleFindByIdCommentFormDefault(
  props?: IComponentProps,
) {
  const viewProps = {
    ...defaultProfileArticleFindByIdCommentFormDefaultProps,
    ...props,
  };
  return (
    <ClientComponent
      variant={viewProps.variant}
      submitLabel={viewProps.submitLabel}
      onPost={viewProps.onPost}
      replyingTo={viewProps.replyingTo}
      placeholder={viewProps.placeholder}
    />
  );
}
