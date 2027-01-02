import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { SlidersHorizontal } from "lucide-react";
import { labels } from "../../../store/shared/Records";
export function Component({ en, items, onSelect }: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-variant={variant}
      data-ds-block="ecommerce.attribute.store-values"
      className="min-w-0"
    >
      <StoreRows
        en={en}
        icon={SlidersHorizontal}
        title={labels(en).attributes}
        label={en ? "Value" : "Значение"}
        empty={en ? "No attributes yet" : "Атрибутов пока нет"}
        record={{ variant, module: "ecommerce", model: "attribute" }}
        rows={items.map((a) => ({
          id: a.id,
          title: a.adminTitle,
          open: () => onSelect(a.id),
        }))}
      />
    </div>
  );
}
