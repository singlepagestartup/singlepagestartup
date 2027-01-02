import { variant, type IComponentProps } from "./interface";
import { ArrowLeft, Wallet as WalletIcon } from "lucide-react";
import { CopyIdentifier } from "../../shared/CopyIdentifier";
import { formatted } from "../../fixtures";

export function Component({
  wallet,
  balance,
  bank,
  language,
  onBack,
}: IComponentProps) {
  const en = language === "en";
  const { available, reserved, code } = balance;
  return (
    <div
      data-module="billing"
      data-model="wallet"
      data-variant={variant}
      data-ds-block="billing.wallet.money-header"
      data-id={wallet.id}
      className="@container min-w-0 px-4 pb-4 pt-1 sm:px-6 sm:pb-6 sm:pt-2"
    >
      <div className="mb-1 flex min-w-0 flex-wrap items-center justify-between gap-x-3 sm:mb-3">
        <button
          type="button"
          className="-ms-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden className="size-4" />
          {en ? "All wallets" : "Все кошельки"}
        </button>
        <CopyIdentifier
          key={wallet.id}
          id={wallet.id}
          language={language}
          address
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground @[36rem]:grid">
            <WalletIcon aria-hidden className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="scroll-mt-36 text-xl font-semibold tracking-tight @[36rem]:text-2xl">
              {wallet.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              {bank ?? (en ? "No servicing bank" : "Без обслуживающего банка")}
            </p>
          </div>
        </div>
        <div
          role="region"
          aria-label={en ? "Account balance" : "Остаток счёта"}
          className="min-w-0 tabular-nums @[36rem]:ms-auto @[36rem]:text-end"
        >
          <p className="text-2xl font-semibold tracking-tight @[36rem]:text-3xl">
            <span className="sr-only">{en ? "Available" : "Доступно"} </span>
            <span>
              {formatted(available, en)} {code}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground @[36rem]:text-sm">
            {en ? "Balance" : "На счёте"} {formatted(available + reserved, en)}{" "}
            {code} · {en ? "Held" : "В резерве"} {formatted(reserved, en)}{" "}
            {code}
          </p>
        </div>
      </div>
    </div>
  );
}
