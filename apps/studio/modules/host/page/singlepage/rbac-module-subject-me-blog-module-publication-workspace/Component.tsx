import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { resolveFrameworkLink } from "../framework/navigation";
import { WorkspacePage } from "../shared/WorkspacePage";

import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  empty,
  create,
  screen = create ? "new" : "list",
  articleId = "design",
  access,
  saveError,
}: IComponentProps = {}) {
  const profile = "/rbac/subjects/publications/[social.profiles.id]";
  const paths = {
    list: "/rbac/subjects/publications",
    profile,
    new: profile + "/new",
    edit: profile + "/edit/[blog.articles.id]",
  };
  const settings = resolveFrameworkLink("/rbac/subjects/settings");
  return (
    <WorkspacePage
      variant={variant}
      path={paths[screen]}
      signedIn={access !== "guest"}
      title={language === "en" ? "My publications" : "Мои публикации"}
      language={language}
      state={state}
    >
      <RbacModuleWidget
        key={JSON.stringify([
          screen,
          articleId,
          empty,
          language,
          access,
          saveError,
        ])}
        settingsHref={typeof settings === "string" ? settings : settings.href}
        accessState={access === "guest" ? undefined : access}
        articleId={screen === "edit" ? articleId : undefined}
        saveError={saveError}
        variant="subject-me-blog-module-publication-workspace"
        language={language}
        empty={empty}
        create={screen === "new"}
      />
    </WorkspacePage>
  );
}
