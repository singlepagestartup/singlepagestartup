import { variant, type IComponentProps } from "./interface";
import { Facts } from "../../../../shared/Facts";
import { Details } from "../../../store/shared/Details";
import { s, stack } from "../../../../shared/store-fields";
import { describe } from "../../../store/shared/catalog";
export function Component({
  item: row,
  en,
  onEdit,
  attributeKey,
  related,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-variant={variant}
      data-ds-block="ecommerce.attribute.store-overview"
      data-id={row.id}
      className="min-w-0"
    >
      <Details
        title={row.adminTitle}
        edit={en ? "Edit attribute" : "Изменить атрибут"}
        onEdit={onEdit}
      >
        <section className={s.panel + " grid gap-6"}>
          <div className={stack + " [overflow-wrap:anywhere]"}>
            <Facts
              rows={[
                [en ? "Internal name" : "Внутреннее название", row.adminTitle],
                [en ? "URL slug" : "Адрес", row.slug],
                [en ? "Variant" : "Вариант", row.variant],
                [en ? "Key" : "Ключ", attributeKey?.title],
                [en ? "Value type" : "Тип значения", attributeKey?.field],
                [en ? "Value" : "Значение", describe(row, attributeKey, en)],
              ]}
            />
          </div>
        </section>
        {related}
      </Details>
    </div>
  );
}
