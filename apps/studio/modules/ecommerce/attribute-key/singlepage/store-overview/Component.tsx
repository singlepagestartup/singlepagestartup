import { variant, type IComponentProps } from "./interface";
import { Facts } from "../../../../shared/Facts";
import { Details } from "../../../store/shared/Details";
import { s, stack } from "../../../../shared/store-fields";
export function Component({ item: row, en, onEdit, related }: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute-key"
      data-variant={variant}
      data-ds-block="ecommerce.attribute-key.store-overview"
      data-id={row.id}
      className="min-w-0"
    >
      <Details
        title={row.title}
        edit={en ? "Edit attribute key" : "Изменить ключ атрибута"}
        onEdit={onEdit}
      >
        <section className={s.panel + " grid gap-6"}>
          <div className={stack + " [overflow-wrap:anywhere]"}>
            <Facts
              rows={[
                [en ? "Internal name" : "Внутреннее название", row.adminTitle],
                [en ? "URL slug" : "Адрес", row.slug],
                [en ? "Variant" : "Вариант", row.variant],
                [en ? "Type" : "Тип", row.type],
                [en ? "Value type" : "Тип значения", row.field],
                [en ? "Prefix" : "Префикс", row.prefix],
                [en ? "Suffix" : "Суффикс", row.suffix],
              ]}
            />
          </div>
        </section>
        {related}
      </Details>
    </div>
  );
}
