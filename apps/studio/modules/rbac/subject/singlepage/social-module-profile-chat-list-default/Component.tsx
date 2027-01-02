import { variant, type IComponentProps } from "./interface";
import { Component as SocialModuleWidget } from "../../../../social/widget";
export function Component({
  id,
  variant: _,
  listRef,
  ...view
}: IComponentProps) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.social-module-profile-chat-list-default"
      data-id={id}
      ref={listRef}
      className="h-full min-h-0"
    >
      <SocialModuleWidget {...view} variant="chat-list-default" />
    </div>
  );
}
