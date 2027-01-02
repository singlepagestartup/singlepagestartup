import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { labels } from "../../../store/shared/Records";
import { describe } from "../../../store/shared/catalog";
import { s } from "../../../../shared/store-fields";
import { Plus, SlidersHorizontal } from "lucide-react";
export function Component({
  items,
  en,
  onSelect,
  onCreate,
  keys,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-variant={variant}
      data-ds-block="ecommerce.attribute.store-list"
      className="min-w-0"
    >
      <StoreRows
        en={en}
        title={labels(en).attributes}
        label={en ? "Name" : "Название"}
        placeholder={en ? "Search by name" : "Поиск по названию"}
        icon={SlidersHorizontal}
        valueLabel={en ? "Value" : "Значение"}
        empty={en ? "No entries yet." : "Записей пока нет."}
        record={{ variant, module: "ecommerce", model: "attribute" }}
        action={
          <button type="button" className={s.primary} onClick={onCreate}>
            <Plus />
            {en ? "New attribute" : "Новый атрибут"}
          </button>
        }
        rows={items.map((x) => ({
          id: x.id,
          title: x.adminTitle,
          hint: x.slug,
          value: describe(
            x,
            keys.find((k) => k.id === x.keyId),
            en,
          ),
          open: () => onSelect(x.id),
        }))}
      />
    </div>
  );
}
