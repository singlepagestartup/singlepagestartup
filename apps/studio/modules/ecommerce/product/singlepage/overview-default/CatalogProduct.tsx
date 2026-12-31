import { ProductOverviewPurchase } from "../overview-purchase/Component";
import type { ProductOverviewDefaultProps } from "./interface";

type Props = Pick<
  ProductOverviewDefaultProps,
  "categories" | "hero" | "purchase"
>;
export function CatalogProduct({ categories, hero, purchase }: Props) {
  const offer = purchase.catalogOffer;
  const ru = offer?.language === "ru";
  return (
    <article
      data-module="ecommerce"
      data-model="product"
      data-id={purchase.id}
      data-variant="overview-default"
      data-ds-block="ecommerce.product.overview-default"
      data-ds-layer="singlepage"
      className="min-w-0 space-y-8 text-foreground"
    >
      <header className="grid overflow-hidden rounded-3xl border border-border bg-card lg:grid-cols-2">
        <div className="flex min-w-0 flex-col justify-center gap-5 bg-default p-6 text-default-foreground sm:p-10">
          {categories?.length ? (
            <nav
              className="flex flex-wrap gap-2 px-6 pt-6"
              aria-label={ru ? "Категории товара" : "Product categories"}
            >
              {categories.map((category) => (
                <a
                  key={category.id}
                  href={category.href}
                  target="_top"
                  className="inline-flex min-h-8 max-w-full items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-card-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {category.label}
                </a>
              ))}
            </nav>
          ) : null}
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {hero.title}
          </h1>
          <p className="mb-11 whitespace-pre-line text-base leading-7 text-default-muted-foreground">
            {hero.subtitle}
          </p>
        </div>
        <div className="min-w-0 p-4 sm:p-6">
          {hero.image ? (
            <img
              src={hero.image}
              alt=""
              className="aspect-[16/9] w-full rounded-2xl object-cover"
            />
          ) : null}
        </div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="min-w-0 space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-8">
          <h2 className="text-xl font-semibold">
            {ru ? "Характеристики" : "Product details"}
          </h2>
          <div className="space-y-1">
            <p className="font-semibold">{purchase.priceLabel}</p>
            {offer?.kind === "metered" && (
              <p className="text-xs text-muted-foreground">{offer.store}</p>
            )}
          </div>
          <p className="whitespace-pre-line text-sm leading-5 text-muted-foreground sm:text-base sm:leading-6">
            {hero.description}
          </p>
        </section>
        <ProductOverviewPurchase {...purchase} variant="overview-purchase" />
      </div>
    </article>
  );
}
