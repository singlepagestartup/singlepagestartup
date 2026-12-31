import { variant, type IComponentProps } from "./interface";
import { EcommerceCartFlowDefault as ClientComponent } from "./ClientComponent";
import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { getCatalogProduct } from "../shared/Catalog";
import { CatalogPage, MissingCatalogItem } from "../shared/CatalogPage";

export type { IComponentVariantProps } from "./interface";

export function EcommerceCartFlowDefault({
  productSlug = "framework-business-brief",
  language = "ru",
  withImage = false,
}: IComponentProps = {}) {
  if (productSlug === "website-development")
    return <ClientComponent variant={variant} />;
  const product = getCatalogProduct(productSlug, language);
  return (
    <CatalogPage variant={variant} language={language}>
      {product ? (
        <EcommerceModuleWidget
          variant="product-overview-default"
          hero={{
            image:
              product.image ||
              (withImage
                ? "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png"
                : ""),
            title: product.title,
            subtitle: product.summary,
            description: product.description,
            category: product.category?.label ?? "",
            breadcrumb: [],
          }}
          categories={product.category ? [product.category] : []}
          purchase={{
            id: product.slug,
            slug: product.slug,
            title: product.title,
            catalogOffer: product.offer,
            priceLabel: product.priceLabel,
          }}
        />
      ) : (
        <MissingCatalogItem language={language} />
      )}
    </CatalogPage>
  );
}
