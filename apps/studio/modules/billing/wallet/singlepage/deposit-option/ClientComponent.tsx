"use client";
import { Component as SharedIcon } from "../../../../shared/icon";
import { variant, type IComponentPropsExtended } from "./interface";
export function Component({
  wallet,
  name,
  checked,
  onSelect,
  balance,
}: IComponentPropsExtended) {
  return (
    <label
      data-module="billing"
      data-model="wallet"
      data-id={wallet.id}
      data-variant={variant}
      className="relative grid h-full grid-rows-[auto_1fr_auto] gap-1 @[26rem]/inputs:p-4 min-h-11 min-w-0 cursor-pointer rounded-xl border border-input bg-card p-3 text-sm font-medium hover:border-muted-foreground has-checked:border-foreground has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-default"
    >
      <span className="flex items-center justify-between gap-1 text-muted-foreground">
        <span className="flex items-center gap-2 text-xs">
          <SharedIcon variant="phosphor" name="wallet" className="size-5" />
          ·· {wallet.id.slice(-4)}
        </span>
        <input
          type="radio"
          name={name}
          checked={checked}
          value={wallet.id}
          onChange={() => onSelect?.(wallet.id)}
          className="size-5 shrink-0 appearance-none rounded-full border border-muted-foreground bg-card checked:border-4 checked:border-primary checked:bg-foreground focus-visible:outline-none"
        />
      </span>
      <span className="mt-1 text-xs font-semibold @[18rem]/inputs:text-sm @[26rem]/inputs:text-base">
        {wallet.title}
      </span>
      <span className="text-xs font-normal tabular-nums text-muted-foreground @[26rem]/inputs:text-sm">
        {balance}
      </span>
    </label>
  );
}
