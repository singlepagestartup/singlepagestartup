import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";

import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  empty,
  longValues,
  create,
}: IComponentProps = {}) {
  return (
    <WorkspacePage
      variant={variant}
      path="/rbac/subjects/publications"
      title={language === "en" ? "My publications" : "Мои публикации"}
      language={language}
      state={state}
    >
      <RbacModuleWidget
        variant="subject-me-blog-module-publication-workspace"
        language={language}
        empty={empty}
        longValues={longValues}
        create={create}
      />
    </WorkspacePage>
  );
}
