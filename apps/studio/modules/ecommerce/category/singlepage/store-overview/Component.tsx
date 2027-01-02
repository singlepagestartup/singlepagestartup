import { variant, type IComponentProps } from "./interface";
import { Facts } from "../../../../shared/Facts";
import { Details } from "../../../store/shared/Details";
import { s, stack } from "../../../../shared/store-fields";
export function Component({
  item: row,
  en,
  onEdit,
  gallery,
  related,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="category"
      data-variant={variant}
      data-ds-block="ecommerce.category.store-overview"
      data-id={row.id}
      className="min-w-0"
    >
      <Details
        title={row.title}
        edit={en ? "Edit category" : "Изменить категорию"}
        onEdit={onEdit}
      >
        <section
          className={
            s.panel + " grid gap-6" + (gallery ? " md:grid-cols-2" : "")
          }
        >
          {gallery}
          <div className={stack + " [overflow-wrap:anywhere]"}>
            <strong>{row.subtitle}</strong>
            <p className="whitespace-pre-line leading-7">{row.description}</p>
            <Facts
              rows={[
                [en ? "Internal name" : "Внутреннее название", row.adminTitle],
                [en ? "URL slug" : "Адрес", row.slug],
                [en ? "Variant" : "Вариант", row.variant],
                [
                  en ? "Widgets" : "Виджеты",
                  row.widgets.map((b) => b.title || b.type).join(", "),
                ],
                ["CSS", row.className],
              ]}
            />
          </div>
        </section>
        {related}
      </Details>
    </div>
  );
}
