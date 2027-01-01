"use client";
import { useState, type ReactNode } from "react";
import { Component as Layout } from "../../../layout";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import { catalogHref } from "./Catalog";

interface ICatalogPageProps {
  variant: "ecommerce-module-category-slug";
  language: "ru" | "en";
  children: ReactNode;
}

export function CatalogPage({
  variant,
  language,
  children,
}: ICatalogPageProps) {
  const [open, setOpen] = useState(false);
  const route = "/ecommerce/categories/[ecommerce.categories.slug]";
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant={variant}
      lang={language}
    >
      <Layout
        variant="website"
        language={language}
        activeHref={route}
        footer="default"
        signedIn={false}
        cartButton={
          <EcommerceModuleCart
            variant="button-default"
            label={language === "ru" ? "Открыть корзину" : "Open cart"}
            count={0}
            onClick={() => setOpen(true)}
          />
        }
        cartDrawer={
          <EcommerceModuleCart
            variant="drawer-default"
            emptyLanguage={language}
            items={[]}
            isOpen={open}
            productsHref={catalogHref("/framework/services")}
            onClose={() => setOpen(false)}
          />
        }
      >
        <div
          data-ds-page={"host.page." + variant}
          data-ds-route={route}
          className="min-w-0 [overflow-wrap:anywhere]"
        >
          {children}
        </div>
      </Layout>
    </div>
  );
}
