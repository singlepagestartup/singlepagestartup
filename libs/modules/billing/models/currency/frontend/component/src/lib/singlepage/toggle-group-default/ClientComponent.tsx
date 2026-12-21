"use client";

import { cn } from "@sps/shared-frontend-client-utils";
import type { IClientComponentProps } from "./interface";
import { FormField } from "@sps/ui-adapter";

export function Component(props: IClientComponentProps) {
  return (
    <div className={cn("w-full flex flex-col", props.className)}>
      <FormField
        ui="shadcn"
        type="toggle-group"
        label={props.label}
        name={props.formFieldName}
        form={props.form}
        options={props.data.map((currency) => [
          currency.id,
          currency.symbol,
          <span
            key={currency.id}
            data-module="billing"
            data-model="currency"
            data-id={currency.id}
            data-variant={props.variant}
          >
            {currency.symbol}
          </span>,
        ])}
      />
    </div>
  );
}
