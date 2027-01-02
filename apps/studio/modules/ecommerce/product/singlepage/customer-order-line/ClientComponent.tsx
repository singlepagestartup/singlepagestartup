"use client";

import { memo, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import { ProductCartDefault } from "../cart-default/Component";
import {
  orderProducts,
  orderProductHref,
} from "../overview-default/orderProducts";
import { formatCartMoney, formatPurchaseMoney } from "../../../cart/shared";
import type { IComponentProps } from "./interface";

export const Component = memo(function CustomerOrderLine({
  data,
  language,
  quantity,
  priceLabel,
  coverUrl,
}: IComponentProps) {
  const [failedCover, setFailedCover] = useState<string>();
  const ru = language === "ru";
  const locale = ru ? "ru" : "en";
  const product = Object.hasOwn(orderProducts, data.id)
    ? orderProducts[data.id as keyof typeof orderProducts]
    : undefined;
  const title =
    data.title?.[language] ||
    product?.title[locale] ||
    data.title?.en ||
    Object.values(data.title ?? {}).find(Boolean) ||
    (ru ? `Товар ${data.id}` : `Product ${data.id}`);
  return (
    <article
      data-module="ecommerce"
      data-model="product"
      data-id={data.id}
      data-variant="customer-order-line"
      className="min-w-0 py-4"
    >
      {product ? (
        <ProductCartDefault
          variant="cart-default"
          compact
          showRemove={false}
          language={locale}
          href={orderProductHref(product.slug, locale)}
          target="_top"
          lineTotalLabel={priceLabel}
          item={{
            id: data.id,
            productId: data.id,
            slug: product.slug,
            image: product.image,
            title,
            price: product.amount,
            currency: "RUB",
            priceLabel: ru
              ? `${formatPurchaseMoney(product.amount, "RUB")} за шт.`
              : `${formatCartMoney(product.amount, "RUB")} each`,
            quantity,
          }}
        />
      ) : (
        <div className="grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_fit-content(38%)] items-center gap-2 sm:gap-4">
          <span
            aria-hidden="true"
            className="grid size-12 place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground sm:size-16"
          >
            {coverUrl && coverUrl !== failedCover ? (
              <img
                src={coverUrl}
                alt=""
                width={80}
                height={80}
                loading="lazy"
                className="size-full object-cover"
                onError={() => setFailedCover(coverUrl)}
              />
            ) : (
              <SharedIcon variant="phosphor" name="package" size={24} />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="wrap-anywhere text-base font-semibold leading-snug">
              {title}
            </h3>
            {!data.slug && (
              <p className="mt-1 text-sm text-muted-foreground">
                {ru ? "Товар недоступен" : "Product unavailable"}
              </p>
            )}
          </div>
          <div className="min-w-0 space-y-1 text-right text-sm tabular-nums">
            <p className="text-muted-foreground">
              {ru ? `${quantity} шт.` : `Qty ${quantity}`}
            </p>
            <p className="wrap-anywhere font-medium">
              {priceLabel || (ru ? "Цена не сохранилась" : "Price unavailable")}
            </p>
          </div>
        </div>
      )}
    </article>
  );
});
