import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import type { IComponentProps } from "./interface";
import { ArticleFindByIdTagFind } from "../article-find-by-id-tag-find-default/Component";
import {
  Component as Article,
  type ArticleOverviewDefaultProps,
  defaultArticleOverviewDefaultProps,
} from "../../../article/index";

export { defaultArticleOverviewDefaultProps };
export type { ArticleOverviewDefaultProps };

export function ArticleOverviewDefaultWidget({
  access,
  ...props
}: IComponentProps = {}) {
  const title = "How this page is built";
  const sections = props.outline ?? defaultArticleOverviewDefaultProps.outline;
  const showExample = access && props.widgets === undefined;
  return (
    <div
      data-ds-block="blog.widget.article-overview-default"
      data-ds-imports="blog.article.overview-default"
      data-ds-layer="singlepage"
      data-ds-routes="blog.article.overview-default"
      data-module="blog"
      data-model="widget"
      data-variant={props?.variant ?? "article-overview-default"}
    >
      <Article
        {...props}
        variant="overview-default"
        outline={
          showExample
            ? [...sections, { id: "article-structure", title }]
            : sections
        }
        widgets={
          showExample ? (
            <>
              <div
                className="@container mt-6 border-t border-border [&>section]:px-0 [&>section]:py-8"
                data-module="blog"
                data-relation="articles-to-website-builder-module-widgets"
                data-variant="default"
                data-id="2454ba39-1248-4152-bb26-2f63ac9b6ad2"
              >
                <WebsiteBuilderModuleWidget
                  variant="content-definition-grid"
                  recordId="c064fe8a-23bf-4907-9cdf-0b4ca595163d"
                  id="article-structure"
                  title={title}
                  columns={2}
                  items={[
                    {
                      id: "article",
                      title: "Blog",
                      description:
                        "The article stores its title, introduction and main text. Each block has its own position and access rules.",
                    },
                    {
                      id: "widget",
                      title: "Website Builder",
                      description:
                        "The two columns you’re reading belong to a linked widget. The same layout can appear in another article.",
                    },
                  ]}
                />
              </div>
              <div
                data-module="blog"
                data-relation="articles-to-website-builder-module-widgets"
                data-variant="private"
                data-id="b03fc59a-494b-41fd-a17b-6420c2d25d1f"
              >
                <Article
                  variant="private-content-default"
                  access={access}
                  title="Continue with the reader checklist"
                  description="Subscribers can follow the checks for loading content and testing access in a second session."
                  actionTarget="_top"
                  actionHref={
                    access === "guest"
                      ? "/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method--default"
                      : "/?path=/story/modules-ecommerce-models-widget-singlepage-product-find-tiers--default"
                  }
                >
                  <WebsiteBuilderModuleWidget
                    variant="content-rich"
                    recordId="312972c8-e1fc-4dc5-8dfa-c45cb41cc8b0"
                    content="<h2>Reader checklist</h2><ol><li>Open the article as a guest. Check that the private text is absent.</li><li>Sign in as a subscriber and read the complete section.</li><li>Sign out and confirm the private content disappears.</li></ol>"
                  />
                </Article>
              </div>
            </>
          ) : (
            props.widgets
          )
        }

        tagsCard={
          props?.tagsCard ??
          ((props?.tags ?? defaultArticleOverviewDefaultProps.tags).length >
          0 ? (
            <ArticleFindByIdTagFind
              tags={props?.tags ?? defaultArticleOverviewDefaultProps.tags}
            />
          ) : undefined)
        }
      />
    </div>
  );
}
