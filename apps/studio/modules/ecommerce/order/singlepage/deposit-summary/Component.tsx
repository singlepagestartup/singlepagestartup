import { twMerge } from "tailwind-merge";
import { variant, type IComponentProps } from "./interface";
export function Component({
  language = "en",
  total,
  accountName,
  fee,
  balanceAfter,
  amountId,
  checkoutSlot,
}: IComponentProps) {
  const en = language === "en";
  return (
    <aside
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      aria-label={en ? "Payment summary" : "Расчёт"}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-3xl bg-default p-4 text-default-foreground @4xl/deposit:p-7 @5xl/deposit:p-8"
    >
      <div
        aria-hidden
        className={twMerge(
          "pointer-events-none absolute -right-2 -top-3 h-24 w-32 -rotate-12 scale-[0.6] text-primary @4xl/deposit:right-4 @4xl/deposit:top-2 @4xl/deposit:scale-90",
          total.length > 10 && "hidden",
        )}
      >
        <div className="absolute right-1 top-4 h-16 w-24 rotate-[-15deg] rounded-xl border border-primary/40 bg-default"></div>
        <div className="absolute right-3 top-7 grid h-16 w-24 grid-rows-[1fr_auto] rounded-xl border border-primary/80 bg-default p-3">
          <div className="h-3 w-4 rounded-sm bg-primary" />
          <div className="flex items-center justify-between">
            <div className="h-1 w-8 rounded-full bg-primary/60" />
            <div className="flex -space-x-1.5">
              <div className="size-3 rounded-full border border-primary" />
              <div className="size-3 rounded-full bg-primary/70" />
            </div>
          </div>
        </div>
      </div>
      <h2 className="pe-24 text-sm font-medium text-default-muted-foreground">
        {en ? "Total to pay" : "К оплате"}
      </h2>
      <output
        htmlFor={amountId}
        className={twMerge(
          "relative mt-0.5 pe-20 text-2xl font-semibold leading-tight tracking-tight tabular-nums @4xl/deposit:mt-2 @4xl/deposit:text-4xl",
          total.length > 10 && "pe-0 text-xl @4xl/deposit:text-2xl",
        )}
      >
        {total}
      </output>
      <dl className="my-3 grid gap-2 border-y border-default-foreground/20 py-3 text-sm @4xl/deposit:my-5 @4xl/deposit:gap-3 @4xl/deposit:py-5 [&>div]:flex [&>div]:flex-wrap [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-1 [&>div]:gap-x-4 [&_dt]:text-default-muted-foreground [&_dd]:ms-auto [&_dd]:text-end [&_dd]:font-medium [&_dd]:tabular-nums">
        <div>
          <dt>{en ? "To" : "На счёт"}</dt>
          <dd>{accountName}</dd>
        </div>
        <div>
          <dt>{en ? "Fee" : "Комиссия"}</dt>
          <dd>{fee}</dd>
        </div>
        <div>
          <dt>{en ? "Balance after top-up" : "После пополнения"}</dt>
          <dd className="text-base text-primary" aria-live="polite">
            {balanceAfter}
          </dd>
        </div>
      </dl>
      {checkoutSlot}
    </aside>
  );
}
