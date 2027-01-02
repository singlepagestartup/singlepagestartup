import { variant, type IComponentProps } from "./interface";
export function Component({ code, label }: IComponentProps) {
  return (
    <span
      data-module="billing"
      data-model="currency"
      data-variant={variant}
      data-ds-block="billing.currency.money-label"
      data-id={code}

      className="min-w-0 truncate"
      title={label}
    >
      {label}
    </span>
  );
}
