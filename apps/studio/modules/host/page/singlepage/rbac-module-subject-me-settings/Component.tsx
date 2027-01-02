import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { settingsPaths } from "../framework/profile";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  isAdmin,
  initialSection,
}: IComponentProps = {}) {
  return (
    <WorkspacePage
      variant={variant}
      path={settingsPaths[initialSection ?? "profile"]}
      title={language === "en" ? "Account" : "Аккаунт"}
      language={language}
      state={state}
      isAdmin={isAdmin}
    >
      <RbacModuleWidget
        variant="subject-me-profile-settings"
        language={language}
        initialSection={initialSection}
      />
    </WorkspacePage>
  );
}
