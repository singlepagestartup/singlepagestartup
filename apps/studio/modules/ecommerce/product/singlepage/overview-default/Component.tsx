import type { IComponentProps } from "./interface";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { ProductGallery } from "../gallery/Component";
import { ProductOverviewPurchase } from "../overview-purchase/Component";
import { defaultProductOverviewDefaultProps } from "./fixtures";
export type { ProductOverviewDefaultProps } from "./interface";
export { defaultProductOverviewDefaultProps };

export function ProductOverviewDefault(props: IComponentProps = {}) {
  const { product, gallery, widgets, purchase } = {
    ...defaultProductOverviewDefaultProps,
    ...props,
  };
  return (
    <article
      data-module="ecommerce"
      data-model="product"
      data-id={product.id}
      data-variant="overview-default"
      data-ds-block="ecommerce.product.overview-default"
      data-ds-imports="ecommerce.product.overview-purchase ecommerce.product.gallery website-builder.widget.content-feature-split website-builder.widget.content-rich"
      data-ds-layer="singlepage"
      className="@container mx-auto w-full max-w-7xl min-w-0 space-y-6 px-4 py-6 text-foreground sm:px-6 lg:px-8 lg:py-10 [overflow-wrap:anywhere]"
    >
      <div
        className={
          purchase
            ? "grid grid-cols-[4rem_1fr] items-center gap-4 sm:grid-cols-[8rem_1fr] sm:gap-6"
            : "grid items-start gap-6 rounded-3xl border border-border bg-card p-4 sm:p-6 @4xl:grid-cols-2 @4xl:gap-10 @4xl:p-8"
        }
      >
        <ProductGallery
          key={product.id}
          embedded
          productId={product.id}
          title={product.title}
          images={gallery}
        />
        <div className="min-w-0 space-y-6 self-center">
          <header className="space-y-3">
            <p
              className="text-sm font-medium text-muted-foreground"
              data-module="ecommerce"
              data-relation="categories-to-products"
              data-variant="default"
              data-id={product.categoryPlacementId}
            >
              <span
                data-module="ecommerce"
                data-model="category"
                data-id={product.categoryId}
                data-variant="default"
              >
                {product.category}
              </span>
            </p>
            <h1
              className={
                purchase
                  ? "text-3xl font-semibold tracking-tight"
                  : "text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
              }
            >
              {product.title}
            </h1>
            <p className="max-w-prose text-pretty leading-6 text-muted-foreground">
              {product.shortDescription}
            </p>
          </header>
          {!purchase && <ProductOverviewPurchase product={product} />}
        </div>
      </div>
      {purchase}
      {product.attributes?.length ? (
        <section className="rounded-3xl border border-border bg-card p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Product details
          </h2>
          <dl className="mt-4 grid gap-x-12 text-sm @3xl:grid-cols-2">
            {product.attributes.map((attribute) => (
              <div
                key={attribute.id}
                data-module="ecommerce"
                data-relation="products-to-attributes"
                data-id={attribute.placementId}
                data-variant="default"
                className="flex items-baseline justify-between gap-5 border-t border-border py-3.5"
              >
                <dt
                  data-module="ecommerce"
                  data-relation="attribute-keys-to-attributes"
                  data-id={attribute.keyPlacementId}
                  data-variant="default"
                  className="text-muted-foreground"
                >
                  <span
                    data-module="ecommerce"
                    data-model="attribute-key"
                    data-id={attribute.keyId}
                    data-variant="default"
                  >
                    {attribute.label}
                  </span>
                </dt>
                <dd
                  data-module="ecommerce"
                  data-model="attribute"
                  data-id={attribute.id}
                  data-variant="default"
                  className="text-right font-medium"
                >
                  {attribute.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {widgets.map(({ id, widget }) => (
        <div
          key={id}
          data-module="ecommerce"
          data-relation="products-to-website-builder-module-widgets"
          data-id={id}
          data-variant="default"
          className="overflow-hidden rounded-3xl border border-border bg-card"
        >
          <WebsiteBuilderModuleWidget {...widget} />
        </div>
      ))}
    </article>
  );
}
