import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { labels } from "../../../store/shared/Records";
import { s } from "../../../../shared/store-fields";
import { Plus, KeyRound } from "lucide-react";
export function Component({ items, en, onSelect, onCreate }: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute-key"
      data-variant={variant}
      data-ds-block="ecommerce.attribute-key.store-list"
      className="min-w-0"
    >
      <StoreRows
        en={en}
        title={labels(en).attributeKeys}
        label={en ? "Name" : "Название"}
        placeholder={en ? "Search by name" : "Поиск по названию"}
        icon={KeyRound}
        valueLabel={en ? "Value type" : "Тип значения"}
        empty={en ? "No entries yet." : "Записей пока нет."}
        record={{ variant, module: "ecommerce", model: "attribute-key" }}
        action={
          <button type="button" className={s.primary} onClick={onCreate}>
            <Plus />
            {en ? "New attribute key" : "Новый ключ атрибута"}
          </button>
        }
        rows={items.map((x) => ({
          id: x.id,
          title: x.title,
          hint: x.slug,
          value: x.field,
          open: () => onSelect(x.id),
        }))}
      />
    </div>
  );
}
