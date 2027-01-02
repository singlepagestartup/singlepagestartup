import { variant, type IComponentProps } from "./interface";
import { Component as SharedIcon } from "../../../../shared/icon";
import { currencies, formatted } from "../../../wallet/fixtures";
import { styles } from "../../../wallet/shared/styles";
export function Component({
  balance,
  selected,
  language,
  onChange,
}: IComponentProps) {
  const item = currencies.find((c) => c.code === balance.code);
  const amount = (value: bigint) => formatted(value, language === "en");
  return (
    <button
      type="button"
      className={styles.row + " cursor-pointer aria-pressed:bg-muted"}
      aria-pressed={selected}
      data-id={balance.code}
      data-module="billing"
      data-model="currency"
      data-variant={variant}
      data-ds-block="billing.currency.money-balance"
      onClick={() => {
        onChange(balance.code);
      }}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-lg font-semibold">
        {item?.symbol}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-sm font-semibold">
          {balance.code}{" "}
          {selected && <SharedIcon variant="phosphor" name="check" size={20} />}
        </span>
        <span className="block text-xs text-muted-foreground">
          {item?.[language] ?? balance.code}
        </span>
      </span>
      <span className="max-w-1/2 text-end text-sm font-medium tabular-nums">
        {amount(balance.available)}&nbsp;{balance.code}
      </span>
    </button>
  );
}
