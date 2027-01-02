import { variant, type IComponentProps } from "./interface";
import { Add, Relations } from "../../../../shared/store-fields";
import { labels } from "../../../store/shared/Records";
export function Component({
  en,
  items,
  value,
  onChange,
  onCreate,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="category"
      data-variant={variant}
      data-ds-block="ecommerce.category.store-select"
      className="min-w-0"
    >
      <Relations
        en={en}
        value={value}
        label={labels(en).categories}
        onChange={onChange}
        action={
          <Add
            label={en ? "New category" : "Создать категорию"}
            click={onCreate}
          />
        }
        options={items.map((c) => [c.id, c.title])}
      />
    </div>
  );
}
