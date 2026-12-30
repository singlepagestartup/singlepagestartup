import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import type {
  IAccountOffer,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { variant } from "./interface";

interface IProps {
  offers: IAccountOffer[];
  currencies: IWalletOverview["currencies"];
  language: string;
  notice?: string;
}
export function BankRates({ offers, currencies, language, notice }: IProps) {
  const ru = language === "ru";
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  const amount = (value: string) => formatCurrencyAmount(value, language);
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">
        {ru ? "Курсы банка" : "Bank rates"}
      </h2>
      {notice && <p className="mt-2 text-sm text-muted-foreground">{notice}</p>}
      {offers.length ? (
        offers.map((o) => (
          <article
            key={o.id}
            data-module="ecommerce"
            data-relation="stores-to-products"
            data-id={o.id}
            data-variant={variant}
            className="space-y-2 py-3 text-sm"
          >
            <p>
              {code(o.baseCurrencyId)} / {code(o.quoteCurrencyId)}
            </p>
            <div className="grid grid-cols-2 divide-x rounded-xl bg-muted py-3 text-center">
              <div>
                {ru ? "Банк покупает" : "Bank buys"}
                <strong className="mt-2 block text-xl font-semibold tabular-nums">
                  {o.bid ? amount(o.bid) : "—"}
                </strong>
              </div>
              <div>
                {ru ? "Банк продаёт" : "Bank sells"}
                <strong className="mt-2 block text-xl font-semibold tabular-nums">
                  {o.ask ? amount(o.ask) : "—"}
                </strong>
              </div>
            </div>
            {o.fees &&
              (["bid", "ask"] as const).map((side) => {
                if (!o[side]) return null;
                const source = code(
                  side === "bid" ? o.baseCurrencyId : o.quoteCurrencyId,
                );
                const target = code(
                  side === "bid" ? o.quoteCurrencyId : o.baseCurrencyId,
                );
                const fees = o.fees!.filter(
                  (fee) => !fee.side || fee.side === side,
                );
                return (
                  <p key={side}>
                    {source} → {target} ·{" "}
                    {fees.length
                      ? fees
                          .map((fee) => {
                            const currency =
                              fee.basis === "source" ? source : target;
                            return fee.kind === "fixed"
                              ? `${amount(fee.value)} ${currency}`
                              : `${amount(fee.value)}% ${ru ? "от суммы в" : "of the amount in"} ${currency}`;
                          })
                          .join(" + ")
                      : ru
                        ? "Без комиссии"
                        : "No fee"}
                  </p>
                );
              })}
            <p className="text-xs text-muted-foreground">
              {ru ? "Курс в" : "Rate in"} {code(o.quoteCurrencyId)}{" "}
              {ru ? "за 1" : "per 1"} {code(o.baseCurrencyId)}
            </p>
          </article>
        ))
      ) : notice ? null : (
        <p className="py-4 text-sm">
          {ru ? "Предложений банка пока нет." : "No bank offers yet."}
        </p>
      )}
    </section>
  );
}
