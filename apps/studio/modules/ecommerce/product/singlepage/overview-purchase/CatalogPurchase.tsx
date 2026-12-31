import { Component as SharedIcon } from "../../../../shared/icon";
import { Component as WebsiteBuilderModuleButton } from "../../../../website-builder/button";
import { UnavailableOffer } from "../shared/UnavailableOffer";
import type { IComponentProps } from "./interface";

type Offer = NonNullable<IComponentProps["catalogOffer"]>;

export function CatalogPurchase({ offer }: { offer: Offer }) {
  const ru = offer.language === "ru";
  return (
    <section
      id="product-purchase"
      data-ds-block="ecommerce.product.overview-purchase"
      data-ds-layer="singlepage"
      data-module="ecommerce"
      data-model="product"
      data-variant="overview-purchase"
      className="min-w-0 space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-8"
    >
      <h2 className="text-xl font-semibold">
        {ru ? "Оформить заказ" : "Purchase"}
      </h2>
      {offer.kind === "metered" ? (
        <div className="grid gap-3 text-sm">
          <p>{ru ? "Количество — 1" : "Quantity — 1"}</p>
          <label className="relative grid min-w-0 gap-1 text-xs font-medium">
            {ru ? "Магазин" : "Store"}
            <select className="h-12 w-full min-w-0 appearance-none rounded-xl border border-input bg-card px-3 pe-10 text-sm font-normal shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <option>{offer.store}</option>
            </select>
            <SharedIcon
              variant="phosphor"
              name="caret-down"
              className="pointer-events-none absolute end-4 bottom-4 size-4 text-muted-foreground"
            />
          </label>
          <p role="status" className="text-muted-foreground">
            {ru
              ? "Тариф сейчас недоступен."
              : "The rate is currently unavailable."}
          </p>
          <WebsiteBuilderModuleButton
            variant="control"
            appearance="primary"
            type="button"
            className="w-full"
            disabled
          >
            {ru ? "Добавить в корзину" : "Add to cart"}
          </WebsiteBuilderModuleButton>
        </div>
      ) : offer.kind === "deposit" ? (
        <a
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          href={offer.href}
          target="_top"
        >
          {ru ? "Пополнить счёт" : "Add funds"}
          <SharedIcon variant="phosphor" name="arrow-right" size={20} />
        </a>
      ) : (
        <UnavailableOffer ru={ru} />
      )}
    </section>
  );
}
