import { Component as SharedIcon } from "../../../../shared/icon";
import { Component as WebsiteBuilderModuleButton } from "../../../../website-builder/button";
export function UnavailableOffer({
  ru,
  stacked = false,
}: {
  ru: boolean;
  stacked?: boolean;
}) {
  const field =
    "mt-1 h-12 w-full rounded-xl border border-input bg-background px-3 text-sm text-muted-foreground disabled:cursor-not-allowed" +
    (stacked ? " min-w-0 appearance-none pe-10 text-ellipsis shadow-sm" : "");
  const arrow = stacked && (
    <SharedIcon
      variant="phosphor"
      name="caret-down"
      className="pointer-events-none absolute end-4 bottom-4 size-4 text-muted-foreground"
    />
  );
  return (
    <div className="grid gap-3 text-sm">
      <div
        className={
          stacked
            ? "grid grid-cols-2 gap-2"
            : "flex gap-4 items-end justify-between"
        }
      >
        <label
          className={
            stacked
              ? "relative min-w-0 text-xs font-medium"
              : "w-1/2 text-xs font-medium"
          }
        >
          {ru ? "Валюта" : "Currency"}
          <select disabled className={field}>
            <option>{ru ? "Выберите валюту" : "Choose currency"}</option>
          </select>
          {arrow}
        </label>
        <p className={stacked ? "col-span-2 text-end" : "text-end"}>
          —
          <span className="block text-xs text-muted-foreground">
            {ru ? "за 1 шт." : "per unit"}
          </span>
        </p>
      </div>
      <label className="relative block min-w-0 text-xs font-medium">
        {ru ? "Магазин" : "Store"}
        <select disabled className={field}>
          <option>{ru ? "Выберите магазин" : "Choose store"}</option>
        </select>
        {arrow}
      </label>
      <p className="text-muted-foreground">
        {ru ? "Нет доступных предложений." : "No offers available."}
      </p>
      <div className="rounded-xl border border-border p-3 font-medium">
        {ru ? "Расчёт" : "Summary"}
        <div className="mt-2 flex justify-between border-t border-border pt-2 text-xs">
          <span>{ru ? "Итого" : "Total"}</span>
          <span>{ru ? "Нужен выбор" : "Select an offer"}</span>
        </div>
      </div>
      <WebsiteBuilderModuleButton
        type="button"
        disabled
        variant="control"
        appearance="primary"
        className="w-full"
      >
        {ru ? "Добавить в корзину" : "Add to cart"}
      </WebsiteBuilderModuleButton>
      <WebsiteBuilderModuleButton
        type="button"
        disabled
        variant="control"
        appearance="secondary"
        className="w-full"
      >
        <SharedIcon variant="phosphor" name="credit-card" size={20} />
        {ru ? "Купить в один шаг" : "One step checkout"}
        <SharedIcon variant="phosphor" name="arrow-right" size={20} />
      </WebsiteBuilderModuleButton>
    </div>
  );
}
