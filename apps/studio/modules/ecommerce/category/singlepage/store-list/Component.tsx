import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { labels } from "../../../store/shared/Records";
import { s } from "../../../../shared/store-fields";
import { Plus, Tags } from "lucide-react";
export function Component({
  items,
  en,
  onSelect,
  onCreate,
  offers,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="category"
      data-variant={variant}
      data-ds-block="ecommerce.category.store-list"
      className="min-w-0"
    >
      <StoreRows
        en={en}
        title={labels(en).categories}
        label={en ? "Name" : "Название"}
        placeholder={en ? "Search by name" : "Поиск по названию"}
        icon={Tags}
        valueLabel={en ? "Offers" : "Предложения"}
        empty={en ? "No entries yet." : "Записей пока нет."}
        record={{ variant, module: "ecommerce", model: "category" }}
        action={
          <button type="button" className={s.primary} onClick={onCreate}>
            <Plus />
            {en ? "New category" : "Новая категория"}
          </button>
        }
        rows={items.map((x) => ({
          id: x.id,
          title: x.title,
          hint: x.slug,
          image: x.photos[0],
          value: offers.filter((p) => p.categoryIds.includes(x.id)).length,
          open: () => onSelect(x.id),
        }))}
      />
    </div>
  );
}
