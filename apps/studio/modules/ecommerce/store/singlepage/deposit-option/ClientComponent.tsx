"use client";
import { Component as SharedIcon } from "../../../../shared/icon";
import { variant, type IComponentPropsExtended } from "./interface";
export function Component({
  store,
  name,
  checked,
  onSelect,
}: IComponentPropsExtended) {
  return (
    <label
      data-module="ecommerce"
      data-model="store"
      data-id={store.id}
      data-variant={variant}
      className="relative flex h-full items-center gap-2 @[26rem]/inputs:px-4 min-h-11 min-w-0 cursor-pointer rounded-xl border border-input bg-card p-3 text-sm font-medium hover:border-muted-foreground has-checked:border-foreground has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-default"
    >
      <SharedIcon
        variant="phosphor"
        name="bank"
        className="hidden size-5 shrink-0 text-muted-foreground @[18rem]/inputs:block"
      />
      <span className="flex-1">{store.title}</span>
      <input
        type="radio"
        name={name}
        checked={checked}
        value={store.id}
        onChange={() => onSelect?.(store.id)}
        className="size-5 shrink-0 appearance-none rounded-full border border-muted-foreground bg-card checked:border-4 checked:border-primary checked:bg-foreground focus-visible:outline-none"
      />
    </label>
  );
}
