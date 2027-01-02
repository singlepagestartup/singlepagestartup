import { variant, type IComponentProps } from "./interface";
import { Add, Relations } from "../../../../shared/store-fields";
import { labels } from "../../../store/shared/Records";
import { describe } from "../../../store/shared/catalog";
export function Component({
  en,
  items,
  value,
  onChange,
  onCreate,
  keys,
}: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-variant={variant}
      data-ds-block="ecommerce.attribute.store-select"
      className="min-w-0"
    >
      <Relations
        en={en}
        value={value}
        label={labels(en).attributes}
        onChange={onChange}
        action={
          <Add
            label={en ? "New attribute" : "Создать атрибут"}
            click={onCreate}
          />
        }
        options={items.map((a) => {
          const key = keys.find((k) => k.id === a.keyId);
          return [
            a.id,
            (key?.title ?? "") + " · " + describe(a, key, en),
          ] as const;
        })}
      />
    </div>
  );
}
