import type { IComponentProps, IComponentVariantProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { WorkspacePage } from "../shared/WorkspacePage";
import { PublicProfile, publicProfilePath } from "../shared/PublicProfile";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import { Component as Layout } from "../../../layout";
import { frameworkArticlePreviews } from "../../../../blog/article";
import { Component as BlogModuleWidget } from "../../../../blog/widget";
import { Component as SocialModuleProfile } from "../../../../social/profile";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as WebsiteBuilderModuleButton } from "../../../../website-builder/button";

export function SocialProfileFindByIdOverviewAuthor({
  variant = "social-module-profile-slug-author",
  language = "ru",
  authorSlug = frameworkArticlePreviews[0].authorSlug,
}: IComponentProps = {}) {
  if (authorSlug === studioAccount.subject.slug) {
    return (
      <WorkspacePage
        variant={variant}
        path={publicProfilePath}
        title={studioAccount.profile.title}
        language={language}
      >
        <PublicProfile />
      </WorkspacePage>
    );
  }
  const articles = frameworkArticlePreviews.filter(
    (article) => article.authorSlug === authorSlug,
  );
  const author = articles[0];
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout
        variant="website"
        activeHref="/authors"
        footer="default"
        language={language}
        signedIn={false}
      >
        <div
          className="mx-auto grid w-full min-w-0 max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:px-8"
          data-ds-page="host.page.social-module-profile-slug-author"
        >
          {authorSlug === "studio-author" ? (
            <section className="space-y-7 rounded-2xl border border-border bg-card p-6 sm:p-8">
              <header className="flex items-center gap-4">
                <span
                  className="grid size-14 place-items-center rounded-full bg-muted font-medium text-muted-foreground"
                  aria-hidden
                >
                  М
                </span>
                <h1 className="text-2xl font-semibold">Мария Волкова</h1>
              </header>
              {[
                ["Статьи", "Статей пока нет."],
                ["Проекты", "Публичных проектов пока нет."],
              ].map(([heading, text]) => (
                <section key={heading}>
                  <h2 className="text-xl font-semibold">{heading}</h2>
                  <p className="mt-3 text-sm text-muted-foreground">{text}</p>
                </section>
              ))}
            </section>
          ) : author ? (
            <>
              <SocialModuleProfile
                variant="author-overview-default"
                name={author.authorName}
                subtitle={author.authorRole}
                avatar={author.authorAvatar}
                articleCount={articles.length}
                productCount={0}
                description="Architecture guides with code examples and linked sources from the SinglePageStartup repository."
              />
              <BlogModuleWidget
                variant="article-find-card-default"
                title={`Articles by ${author.authorName}`}
                articles={articles}
                embedded
              />
            </>
          ) : (
            <WebsiteBuilderModuleWidget
              variant="content-page-header"
              compact
              title="This author is not in the journal."
              description="Return to the journal to find the available architecture guides and their author."
            />
          )}
          {authorSlug !== "studio-author" && (
            <div>
              <WebsiteBuilderModuleButton
                variant="secondary"
                label="The Framework journal"
                href="/?path=/story/modules-host-models-page-singlepage-blog-module-article-find--default"
                target="_top"
              />
            </div>
          )}
        </div>
      </Layout>
    </div>
  );
}
