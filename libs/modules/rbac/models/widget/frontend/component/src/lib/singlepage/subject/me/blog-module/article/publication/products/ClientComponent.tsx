"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationHref,
  type IPublicationProduct,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { ChevronRight, Ticket } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { ProfilePicker, Scope, type IPublicationScope } from "../Scope";
import { ProductForm } from "./ProductForm";
import { variant, type IComponentProps } from "./interface";

interface IProductRowProps {
  language: string;
  product: IPublicationProduct;
  currencies: IPublicationProductsContext["currencies"];
}

const ProductRow = memo(function ProductRow({
  language,
  product,
  currencies,
}: IProductRowProps) {
  const text = publicationText(language);
  const interval = product.interval && text[product.interval];
  return (
    <li
      data-module="ecommerce"
      data-relation="stores-to-products"
      data-id={product.offerId}
      data-variant={variant}
    >
      <Link
        data-module="ecommerce"
        data-model="product"
        data-id={product.productId}
        data-variant={variant}
        href={
          "/" +
          encodeURIComponent(language) +
          "/ecommerce/products/" +
          encodeURIComponent(product.slug) +
          "?offer=" +
          encodeURIComponent(product.offerId)
        }
        className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border p-3 text-sm hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
          <Ticket aria-hidden="true" className="size-5" />
        </span>
        <span className="grid min-w-0 gap-1">
          <span className="wrap-anywhere font-semibold">
            {localizedTitle(product.title, language) || product.slug}
          </span>
          <span className="text-muted-foreground">
            {product.type === "subscription" ? text.subscription : text.oneOff}
            {interval ? " · " + interval : ""}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {product.prices
              .map((price) => {
                const currency = currencies.find(
                  ({ id }) => id === price.currencyId,
                );
                const label = currency?.symbol || currency?.slug;
                const amount =
                  language === "ru"
                    ? price.amount.replace(".", ",")
                    : price.amount;
                return label ? amount + " " + label : amount;
              })
              .join(" · ")}
          </span>
        </span>
        <ChevronRight
          className="size-4 text-muted-foreground group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
});

interface IProductsProps extends Pick<
  IPublicationScope,
  "subjectId" | "profile" | "profiles"
> {
  language: string;
}

function ProductsReader({
  language,
  subjectId,
  profile,
  profiles,
}: IProductsProps) {
  const query = subjectApi.publicationProducts({
    id: subjectId,
    socialModuleProfileId: profile.id,
  });
  return (
    <ProductsView
      language={language}
      subjectId={subjectId}
      profile={profile}
      profiles={profiles}
      query={query}
    />
  );
}

interface IProductsViewProps extends Pick<
  IProductsProps,
  "language" | "subjectId" | "profile" | "profiles"
> {
  query: ReturnType<typeof subjectApi.publicationProducts>;
}

function ProductsView({
  language,
  subjectId,
  profile,
  profiles,
  query,
}: IProductsViewProps) {
  const socialModuleProfileId = profile.id;
  const text = publicationText(language);
  const denied =
    query.error &&
    typeof query.error === "object" &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  const context = denied ? undefined : query.data;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ProfilePicker
          language={language}
          view="products"
          profiles={profiles}
          socialModuleProfileId={socialModuleProfileId}
        />
        <Link
          className={settingsFormStyles.secondary}
          href={publicationHref({ language, socialModuleProfileId })}
        >
          {text.myPublications}
        </Link>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {text.productLoading}
        </p>
      )}
      {query.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          {text.productLoadError}
          <button
            type="button"
            className={settingsFormStyles.secondary}
            onClick={() => void query.refetch()}
          >
            {text.retry}
          </button>
        </div>
      )}
      {context && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className={settingsFormStyles.panel + " grid gap-4"}>
            <h3 className={settingsFormStyles.title}>{text.productList}</h3>
            {context.products.length ? (
              <ul className="grid gap-2">
                {context.products.map((product) => (
                  <ProductRow
                    key={product.productId}
                    language={language}
                    product={product}
                    currencies={context.currencies}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{text.noProducts}</p>
            )}
          </section>
          <div className={settingsFormStyles.panel}>
            <ProductForm
              key={socialModuleProfileId}
              language={language}
              subjectId={subjectId}
              socialModuleProfileId={socialModuleProfileId}
              context={context}
              refresh={() => void query.refetch()}
              refreshing={query.isFetching}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function ClientComponent({
  language,
  socialModuleProfileId,
}: Pick<IComponentProps, "language" | "socialModuleProfileId">) {
  return (
    <Scope
      language={language}
      socialModuleProfileId={socialModuleProfileId}
      view="products"
    >
      {(scope) => (
        <ProductsReader
          subjectId={scope.subjectId}
          profile={scope.profile}
          profiles={scope.profiles}
          key={scope.profile.id}
          language={language}
        />
      )}
    </Scope>
  );
}
