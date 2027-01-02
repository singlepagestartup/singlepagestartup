import { variant, type IComponentProps } from "./interface";
import { Choice } from "../../../../shared/store-fields";
export function Component({ en, items, value, onChange }: IComponentProps) {
  return (
    <div
      data-module="ecommerce"
      data-model="attribute-key"
      data-variant={variant}
      data-ds-block="ecommerce.attribute-key.store-select"
      className="min-w-0"
    >
      <Choice
        en={en}
        search
        label={en ? "Attribute key" : "Ключ атрибута"}
        options={items.map((k) => [k.id, k.title])}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
