import { variant, type IComponentProps } from "./interface";
import { Component as SocialModuleWidget } from "../../../../social/widget";
export function Component({
  id,
  variant: _,
  denied,
  ...view
}: IComponentProps) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.social-module-profile-chat-overview-default"
      data-id={id}
      className="flex h-full min-h-0 flex-col"
    >
      {denied ? (
        <>
          {view.navigation}
          <div
            role="alert"
            className="m-auto p-5 text-sm text-muted-foreground"
          >
            {view.language === "en"
              ? "You no longer have access to this chat."
              : "Доступ к этой беседе закрыт."}
          </div>
        </>
      ) : (
        <SocialModuleWidget {...view} variant="chat-overview-default" />
      )}
    </div>
  );
}
