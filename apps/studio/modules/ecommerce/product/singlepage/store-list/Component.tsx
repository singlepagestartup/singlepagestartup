import { variant, type IComponentProps } from "./interface";
import { Package } from "lucide-react";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { kinds, offerPrice } from "../../../../ecommerce/store/shared/catalog";

export function Component({ items, en, navigate, action }: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="product"
      data-variant={variant}
      data-ds-block="ecommerce.product.store-list"
      className="min-w-0"
    >
      <StoreRows
        icon={Package}
        en={en}
        title={en ? "Offers" : "Предложения"}
        label={en ? "Offer" : "Предложение"}
        action={action}
        valueLabel={en ? "Price" : "Цена"}
        record={{ variant, module: "ecommerce", model: "product" }}
        empty={en ? "No offers yet." : "Предложений пока нет."}
        placeholder={en ? "Name, SKU or slug" : "Название, артикул или адрес"}
        rows={items.map((x) => ({
          id: x.id,
          title: x.title,
          image: x.photos[0],
          hint: [
            x.sku,
            x.slug,
            kinds(en).find(([id]) => id === (x.service || x.kind))?.[1],
          ].join(" · "),
          value: offerPrice(x, en),
          open: () => navigate("productDetail", x.id),
        }))}
      />
    </div>
  );
}
