import { Component as Layout } from "../../../layout";
import { frameworkArticlePreviews } from "../../../../blog/article";
import { frameworkCategoryPreviews } from "../../../../blog/category";
import { Component as BlogModuleWidget } from "../../../../blog/widget";
import { Component as SocialModuleProfile } from "../../../../social/profile";
import { Component as SocialModuleWidget } from "../../../../social/widget";
import { Component as SharedIcon } from "../../../../shared/icon";
import { hostPages, storyHref } from "../framework/routes";
import type { IComponentProps } from "./interface";

export function Component({
  variant = "blog-module-article-slug",
  articleSlug,
  access = "locked",
}: IComponentProps = {}) {
  const article =
    frameworkArticlePreviews.find((item) => item.slug === articleSlug) ??
    frameworkArticlePreviews[0];
  const category = frameworkCategoryPreviews.find(
    (item) => item.slug === article.categorySlug,
  );
  const author =
    storyHref(hostPages["/authors/[social.profiles.id]"]) +
    "&args=authorSlug:" +
    article.authorSlug;
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout variant="website" language="en" activeHref="/blog">
        <BlogModuleWidget
          key={article.id}
          {...article}
          variant="article-overview-default"
          access={access}
          breadcrumb={
            <nav
              aria-label="Article categories"
              className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
            >
              <a
                className="inline-flex min-h-11 items-center gap-2 rounded-lg hover:text-foreground hover:underline"
                href={storyHref(hostPages["/blog"])}
                target="_top"
              >
                <SharedIcon variant="phosphor" name="arrow-left" />
                All articles
              </a>
              {category && (
                <div
                  data-module="blog"
                  data-relation="categories-to-articles"
                  data-id={article.categoryPlacementId}
                  data-variant="default"
                  className="flex items-center gap-2"
                >
                  <span aria-hidden="true">/</span>
                  <a
                    data-module="blog"
                    data-model="category"
                    data-id={category.id}
                    data-variant="default"
                    href={category.href}
                    target={category.target}
                    className="inline-flex min-h-11 items-center rounded-lg hover:text-foreground hover:underline"
                  >
                    {category.title}
                  </a>
                </div>
              )}
            </nav>
          }
          author={
            <div
              data-module="social"
              data-relation="profiles-to-blog-module-articles"
              data-variant="author-default"
              data-id={article.authorPlacementId}
            >
              <SocialModuleProfile
                variant="compact"
                recordId={article.authorId}
                inverse={false}
                name={article.authorName}
                role={article.authorRole}
                avatar={article.authorAvatar}
                href={author}
                target="_top"
              />
            </div>
          }
          commentsContent={
            <SocialModuleWidget
              variant="profile-article-find-by-id-comment-find-default"
              comments={[
                {
                  id: "article-discussion",
                  author: "Alex Lee",
                  avatar: "",
                  date: "Oct 23, 2026",
                  text: "Can I change how the article looks without sending another request?",
                  likes: 2,
                  replies: [
                    {
                      id: "article-reply",
                      author: article.authorName,
                      avatar: article.authorAvatar,
                      date: "Oct 23, 2026",
                      text: "Use the existing reader and pass the loaded record to the new view. The parent still owns the request.",
                      likes: 1,
                    },
                  ],
                },
              ]}
            />
          }
        />
      </Layout>
    </div>
  );
}
