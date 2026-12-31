import type { IComponentProps } from "./interface";
import { Component as Product } from "../../../product";
import { Component as Category } from "../../../category";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  ProductFindCard as ProductWidget,
  defaultProductFindCardProps,
} from "../product-find-card/Component";
export function Component({
  category,
  description,
  products,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="widget"
      data-variant="category-overview-default"
      data-ds-block="ecommerce.widget.category-overview-default"
      data-ds-layer="singlepage"
    >
      <Category
        {...category}
        variant="overview-default"
        backHref={
          category?.backHref ??
          "/?path=/story/modules-ecommerce-models-widget-singlepage-category-find-card--default"
        }
        description={
          description !== undefined ? (
            description
          ) : (
            <WebsiteBuilderModuleWidget
              variant="content-rich"
              content="<p>Websites, applications and tools for your next project. <strong>Explore the collection below.</strong></p>"
            />
          )
        }
      >
        {category?.embedded ? (
          <section className="min-w-0 space-y-5">
            <h2 className="text-2xl font-semibold tracking-tight">
              {category.language === "ru"
                ? "Товары в категории"
                : "Products in this category"}
            </h2>
            <div className="grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products?.map((product) => (
                <Product
                  key={product.id}
                  {...product}
                  variant="card"
                  target="_top"
                />
              ))}
            </div>
          </section>
        ) : (
          <ProductWidget
            variant="product-find-card"
            embedded
            title="Products in this category"
            products={
              products ??
              defaultProductFindCardProps.products.filter(
                (product) => product.category === "development",
              )
            }
          />
        )}
      </Category>
    </div>
  );
}
