"use client";
import { useState } from "react";
import { variant } from "./interface";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import type { CartItem } from "../../../../ecommerce/cart/shared";
import type {
  ProductOverviewDefaultProps,
  ProductCardProps,
} from "../../../../ecommerce/product";
import { Component as Widget } from "../../../widget";
import { Component as Layout } from "../../../layout";
import { catalogHref } from "../shared/Catalog";

const route = "/ecommerce/products/[ecommerce.products.slug]";

export function EcommerceCartFlowDefault({
  overview,
}: {
  overview: ProductOverviewDefaultProps;
}) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const { product } = overview;
  const offers = product.offers?.map((offer) => ({
    ...offer,
    availableQuantity:
      offer.availableQuantity == null
        ? null
        : offer.availableQuantity -
          items.reduce(
            (sum, item) =>
              sum + (item.offerId === offer.id ? item.quantity : 0),
            0,
          ),
  }));
  function adjust(item: CartItem, delta: number) {
    setItems((current) =>
      current
        .map((line) =>
          line.id === item.id
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }
  const add: ProductCardProps["onAddToCart"] = (selection, quote) => {
    const id = JSON.stringify([
      selection.productId,
      selection.offerId,
      selection.currencyId,
      selection.optionValues,
    ]);
    const existing = items.find((item) => item.id === id);
    if (existing) adjust(existing, selection.quantity);
    else
      setItems((current) => [
        ...current,
        {
          id,
          productId: selection.productId,
          offerId: selection.offerId,
          slug: product.slug,
          title: product.title,
          image: product.image,
          quantity: selection.quantity,
          price: quote.unitPrice,
          priceLabel: quote.description,
          currency: quote.currency,
          href:
            product.href ?? catalogHref("/ecommerce/products/" + product.slug),
        },
      ]);
    setOpen(true);
  };
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant={variant}
      lang={product.language ?? "en"}
    >
      <Layout
        variant="website"
        language={product.language ?? "en"}
        activeHref={route}
        footer="default"
        signedIn={false}
        cartButton={
          <EcommerceModuleCart
            variant="button-default"
            label="Open cart"
            count={items.reduce((sum, item) => sum + item.quantity, 0)}
            onClick={() => setOpen(true)}
          />
        }
        cartDrawer={
          <EcommerceModuleCart
            variant="drawer-default"
            isOpen={open}
            onClose={() => setOpen(false)}
            onClear={() => setItems([])}
            items={items.map((item) => ({
              ...item,
              canIncrease:
                offers?.find((offer) => offer.id === item.offerId)
                  ?.availableQuantity !== 0,
            }))}
            onDecrease={(item) => adjust(item, -1)}
            onIncrease={(item) => adjust(item, 1)}
            onRemove={(item) => adjust(item, -item.quantity)}
          />
        }
      >
        <div
          data-ds-page="host.page.ecommerce-module-product-slug"
          data-ds-route={route}
          className="min-w-0"
        >
          <Widget
            variant="default"
            externalModule="ecommerce"
            productProps={{
              ...overview,
              product: { ...product, offers, onAddToCart: add },
            }}
          />
        </div>
      </Layout>
    </div>
  );
}
