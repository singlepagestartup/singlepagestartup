import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  initialSection,
}: IComponentProps = {}) {
  return (
    <WorkspacePage
      variant={variant}
      path="/rbac/subjects/settings"
      title={language === "en" ? "Account settings" : "Настройки аккаунта"}
      language={language}
      state={state}
    >
      <RbacModuleWidget
        variant="subject-me-profile-settings"
        language={language}
        initialSection={initialSection}
        resolveLink={resolveFrameworkLink}
      />
    </WorkspacePage>
  );
}
