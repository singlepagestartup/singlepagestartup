import { Component as Layout } from "../../../layout";
import { Component as BlogModuleWidget } from "../../../../blog/widget";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import type { IComponentProps } from "./interface";

export function BlogFindArticleCard({
  variant = "blog-module-article-find",
}: IComponentProps = {}) {
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout variant="website" language="en" activeHref="/blog">
        <WebsiteBuilderModuleWidget
          variant="content-page-header"
          compact
          eyebrow="Blog"
          title="Inside SinglePageStartup"
          description="Follow a feature from its first component to deployment. Each guide includes code and links to the source."
        />
        <BlogModuleWidget
          variant="category-find-card"
          title="Browse by topic"
          layout="compact"
        />
        <BlogModuleWidget variant="article-find-card-default" />
      </Layout>
    </div>
  );
}
