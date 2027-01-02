import { Component as Product, depositOverview } from "../../../product";
import { variant, type IComponentProps } from "./interface";

const placement = {
  id: "deposit-product-link",
  widgetId: "deposit-products",
  productId: depositOverview.product.id,
};

export function Component({
  language = "en",
  widgetId = placement.widgetId,
  purchase,
}: IComponentProps) {
  const { product, gallery, widgets } = depositOverview;
  return (
    <div
      data-module="ecommerce"
      data-model="widget"
      data-id={widgetId}
      data-variant={variant}
      data-ds-block="ecommerce.widget.deposit-find"
    >
      <div
        data-module="ecommerce"
        data-relation="widgets-to-products"
        data-variant="default"
        data-id={placement.id}
      >
        <Product
          variant="overview-default"
          product={
            language === "en"
              ? product
              : {
                  ...product,
                  title: "Пополнить счёт",
                  category: "Личный счёт",
                  shortDescription: "Выберите банк, счёт и сумму пополнения.",
                }
          }
          gallery={gallery}
          widgets={widgets}
          purchase={purchase}
        />
      </div>
    </div>
  );
}
