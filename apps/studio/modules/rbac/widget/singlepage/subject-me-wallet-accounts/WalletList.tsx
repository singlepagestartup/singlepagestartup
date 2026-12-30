import { Component as SharedIcon } from "../../../../shared/icon";
import { banks, formatted, type Wallet } from "./fixture";
import { styles } from "./styles";

export function WalletList({
  wallets,
  language,
  onSelect,
}: {
  wallets: Wallet[];
  language: "ru" | "en";
  onSelect: (wallet: Wallet) => void;
}) {
  const en = language === "en";
  if (!wallets.length)
    return (
      <section className={styles.panel}>
        <h2 className="font-semibold">
          {en ? "No accounts yet" : "Счетов пока нет"}
        </h2>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {en
            ? "Create an account and choose which currencies to use."
            : "Создайте счёт и выберите валюты для операций."}
        </p>
      </section>
    );
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <table className="w-full table-fixed text-start text-sm">
        <caption className="sr-only">
          {en ? "Accounts" : "Список счетов"}
        </caption>
        <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th
              scope="col"
              className="w-1/2 px-5 py-3 text-start font-medium sm:w-2/5"
            >
              {en ? "Account" : "Счёт"}
            </th>
            <th
              scope="col"
              className="hidden px-2 py-3 text-start font-medium sm:table-cell"
            >
              {en ? "Bank" : "Банк"}
            </th>
            <th
              scope="col"
              className="pe-12 ps-2 py-3 text-end font-medium sm:w-1/3"
            >
              {en ? "Available" : "Доступно"}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {wallets.map((wallet) => {
            const bank =
              banks.find((b) => b.id === wallet.bank)?.[language] ??
              (en ? "No servicing bank" : "Без обслуживающего банка");
            return (
              <tr
                data-module="billing"
                data-model="wallet"
                data-variant="subject-me-wallet-accounts"
                data-id={wallet.id}
                key={wallet.id}
                className="relative transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-within:bg-muted/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <th
                  scope="row"
                  className="py-4 ps-5 pe-2 text-start font-normal"
                >
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl text-start after:absolute after:inset-0 focus-visible:outline-none"
                    onClick={() => onSelect(wallet)}
                  >
                    <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground sm:grid">
                      <SharedIcon variant="phosphor" name="wallet" size={20} />
                    </span>
                    <span className="grid min-w-0 gap-1">
                      <strong className="font-semibold">{wallet.title}</strong>
                      <span className="text-xs text-muted-foreground">
                        •••• {wallet.id}
                      </span>
                      <span className="text-xs text-muted-foreground sm:hidden">
                        {bank}
                      </span>
                    </span>
                  </button>
                </th>
                <td className="hidden px-2 text-muted-foreground sm:table-cell">
                  {bank}
                </td>
                <td className="py-4 ps-2 pe-5 text-end font-medium tabular-nums">
                  <div className="pointer-events-none flex items-center justify-end gap-2">
                    <span className="grid min-w-0 gap-1">
                      {wallet.balances.map((b) => (
                        <span key={b.code}>
                          {formatted(b.available, en)}&nbsp;{b.code}
                        </span>
                      ))}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      <SharedIcon
                        variant="phosphor"
                        name="caret-right"
                        className="size-4"
                      />
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
