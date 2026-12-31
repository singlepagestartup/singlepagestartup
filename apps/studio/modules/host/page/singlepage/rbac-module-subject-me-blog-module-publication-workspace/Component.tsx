import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { resolveFrameworkLink } from "../framework/navigation";
import { WorkspacePage } from "../shared/WorkspacePage";

import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  empty,
  longValues,
  create,
  screen = create ? "new" : "list",
  articleId = "notes",
  access,
  saveError,
}: IComponentProps = {}) {
  const profile = "/rbac/subjects/publications/[social.profiles.id]";
  const paths = {
    list: "/rbac/subjects/publications",
    profile,
    new: profile + "/new",
    edit: profile + "/edit/[blog.articles.id]",
    products: profile + "/products",
  };
  const en = language === "en";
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
      {screen === "products" ? (
        <RbacModuleWidget
          variant="subject-me-blog-module-publication-products"
          language={language}
        />
      ) : (
        <RbacModuleWidget
          key={JSON.stringify([
            screen,
            articleId,
            empty,
            language,
            access,
            saveError,
            longValues,
          ])}
          settingsHref={
            typeof settings === "string"
              ? settings
              : en
                ? settings.href.replace(/--default$/, "--english")
                : settings.href
          }
          accessState={access === "guest" ? undefined : access}
          articleId={screen === "edit" ? articleId : undefined}
          saveError={saveError}
          variant="subject-me-blog-module-publication-workspace"
          language={language}
          empty={empty}
          longValues={longValues}
          create={screen === "new"}
        />
      )}
    </WorkspacePage>
  );
}
