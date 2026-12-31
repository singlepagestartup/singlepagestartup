"use client";
import { useState, type ReactNode } from "react";
import { Component as Layout } from "../../../layout";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import { catalogHref } from "./Catalog";

interface ICatalogPageProps {
  variant: "ecommerce-module-product-slug" | "ecommerce-module-category-slug";
  language: "ru" | "en";
  children: ReactNode;
}

export function CatalogPage({
  variant,
  language,
  children,
}: ICatalogPageProps) {
  const [open, setOpen] = useState(false);
  const route =
    variant === "ecommerce-module-product-slug"
      ? "/ecommerce/products/[ecommerce.products.slug]"
      : "/ecommerce/categories/[ecommerce.categories.slug]";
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
            productsHref={catalogHref("/ecommerce")}
            onClose={() => setOpen(false)}
          />
        }
      >
        <div
          data-ds-page={"host.page." + variant}
          data-ds-route={route}
          className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 pb-20 sm:px-6 lg:px-8 [overflow-wrap:anywhere]"
        >
          {children}
        </div>
      </Layout>
    </div>
  );
}

export function MissingCatalogItem({ language }: { language: "ru" | "en" }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">
        {language === "ru" ? "Страница не найдена" : "Page not found"}
      </h1>
      <a
        href={catalogHref("/ecommerce")}
        target="_top"
        className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {language === "ru" ? "К каталогу" : "Browse products"}
      </a>
    </section>
  );
}
