import { variant, type IComponentProps } from "./interface";
import { useId } from "react";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@sps/shared-ui-shadcn/select/primitives";
export function Component({
  language,
  stores,
  value,
  onChange,
}: IComponentProps) {
  const titleId = useId();
  const en = language === "en";
  return (
    <div
      data-module="ecommerce"
      data-model="store"
      data-variant={variant}
      data-ds-block="ecommerce.store.publication-filter"
      className="grid min-w-0 gap-1.5"
    >
      <label htmlFor={titleId + "-store"} className="text-sm font-medium">
        {en ? "Filter by store" : "Фильтр по магазину"}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={titleId + "-store"}
          className={settingsFormStyles.field + " min-w-0 [&>span]:truncate"}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">
            {en ? "All stores" : "Все магазины"}
          </SelectItem>
          {stores.map((entry) => (
            <SelectItem
              key={entry.id}
              value={entry.id}
              data-module="ecommerce"
              data-model="store"
              data-id={entry.id}
              data-variant={variant}
            >
              {entry[language]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
