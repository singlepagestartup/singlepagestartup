import { variant, type IComponentProps } from "./interface";
import { Component as Layout } from "../../../layout";
import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { getCatalogCategory } from "../shared/Catalog";
import { CatalogPage, MissingCatalogItem } from "../shared/CatalogPage";

export function Component({
  language = "ru",
  categorySlug = "design",
}: IComponentProps = {}) {
  if (categorySlug === "development")
    return (
      <div data-module="host" data-model="page" data-variant={variant}>
        <Layout
          variant="website"
          activeHref="/ecommerce/products"
          footer="compact"
        >
          <EcommerceModuleWidget variant="category-overview-default" />
        </Layout>
      </div>
    );
  const data = getCatalogCategory(categorySlug, language);
  return (
    <CatalogPage variant={variant} language={language}>
      {data ? (
        <EcommerceModuleWidget
          variant="category-overview-default"
          category={{
            title: data.title,
            subtitle: "",
            language,
            embedded: true,
            media: data.image ? (
              <img src={data.image} alt="" className="size-full object-cover" />
            ) : null,
          }}
          description={
            data.description ? (
              <p className="text-sm leading-5 text-muted-foreground sm:text-base sm:leading-6">
                {data.description}
              </p>
            ) : null
          }
          products={data.products.map((product) => ({
            id: product.slug,
            slug: product.slug,
            href: product.href,
            language,
            title: product.title,
            subtitle: "",
            category: data.title,
            categories: product.category ? [product.category] : [],
            image: product.image,
            showMedia: Boolean(product.image),
            priceLabel: "",
            shortDescription: product.summary,
            techStack: [],
            available: false,
            priceNote: product.priceLabel,
            className:
              "rounded-3xl [&>a]:mx-3 [&>a]:mt-3 [&>a]:aspect-[4/3] [&>a]:rounded-2xl",
          }))}
        />
      ) : (
        <MissingCatalogItem language={language} />
      )}
    </CatalogPage>
  );
}
