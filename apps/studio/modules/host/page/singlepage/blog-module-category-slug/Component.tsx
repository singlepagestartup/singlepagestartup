import { Component as Layout } from "../../../layout";
import { Component as BlogModuleWidget } from "../../../../blog/widget";
import { frameworkCategoryPreviews } from "../../../../blog/category";
import type { IComponentProps } from "./interface";
import { storyHref, hostPages } from "../framework/routes";

export function Component({
  variant = "blog-module-category-slug",
  categorySlug,
}: IComponentProps = {}) {
  const category =
    frameworkCategoryPreviews.find((item) => item.slug === categorySlug) ??
    frameworkCategoryPreviews[0];
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout variant="website" language="en" activeHref="/blog">
        <BlogModuleWidget
          key={category.id}
          variant="category-overview-default"
          category={{ ...category, backHref: storyHref(hostPages["/blog"]) }}
        />
        <BlogModuleWidget
          variant="category-find-card"
          title="More topics"
          layout="compact"
          categories={frameworkCategoryPreviews.filter(
            (item) => item.id !== category.id,
          )}
        />
      </Layout>
    </div>
  );
}
