"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Checkbox } from "@sps/shared-ui-shadcn/checkbox";
import { useId, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IWalletOverview,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";
type Source = IWalletCommandResults["rateSources"][number];

export function CurrencyRateSources({
  subjectId,
  currencyId,
  language,
}: {
  subjectId: string;
  currencyId?: string;
  language: string;
}) {
  const overview = api.walletAccounts({ id: subjectId });
  if (overview.isError) {
    return (
      <p role="alert">
        {language === "ru"
          ? "Не удалось загрузить валюты."
          : "Could not load currencies."}
      </p>
    );
  }
  if (overview.isPending) {
    return (
      <p role="status">
        {language === "ru" ? "Загрузка валют…" : "Loading currencies…"}
      </p>
    );
  }
  if (!overview.data?.canManageRateSources) return null;
  return (
    <RateSources
      subjectId={subjectId}
      language={language}
      currencies={overview.data.currencies}
      currencyId={currencyId}
      initiallyOpen
    />
  );
}
export function RateSources({
  subjectId,
  language,
  currencies,
  currencyId,
  initiallyOpen,
}: {
  initiallyOpen?: boolean;
  subjectId: string;
  language: string;
  currencies: IWalletOverview["currencies"];
  currencyId?: string;
}) {
  const ru = language === "ru",
    reading = api.walletRead({
      id: subjectId,
      data: { operation: "rateSources" },
    });
  const pairs = api.walletRead({
    id: subjectId,
    data: { operation: "ratePairs" },
  });
  const [edit, setEdit] = useState<Source | null>(null),
    [chart, setChart] = useState<Source | null>(null);
  const [pendingId, setPendingId] = useState(""),
    [message, setMessage] = useState("");
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  async function refresh(id: string) {
    setPendingId(id);
    setMessage("");
    try {
      await api.walletCommand({
        id: subjectId,
        data: { operation: "refreshSource", sourceId: id },
      });
      setMessage(ru ? "Курс обновлён." : "Rate refreshed.");
    } catch (e) {
      setMessage(String(e));
    } finally {
      setPendingId("");
    }
  }
  return (
    <details
      open={initiallyOpen || undefined}
      className="space-y-4 rounded-xl border bg-white p-4"
    >
      <summary className="cursor-pointer font-semibold">
        {ru ? "Источники курсов" : "Rate sources"}
      </summary>
      {(reading.isError || pairs.isError) && (
        <p role="alert">
          {ru ? "Источники недоступны." : "Rate sources unavailable."}
        </p>
      )}
      {reading.data &&
        pairs.data
          ?.filter(
            (pair) =>
              (!currencyId ||
                pair.baseCurrencyId === currencyId ||
                pair.quoteCurrencyId === currencyId) &&
              !reading.data?.some((source) => source.pairId === pair.id),
          )
          .map((pair) => (
            <div
              key={pair.id}
              className="flex items-center justify-between gap-3 border-b py-3 text-sm"
            >
              <strong>
                {code(pair.baseCurrencyId)} / {code(pair.quoteCurrencyId)}
              </strong>
              <span>
                {ru ? "Источник не настроен" : "No rate source configured"}
              </span>
            </div>
          ))}
      {reading.data
        ?.filter(
          (row) =>
            !currencyId ||
            row.baseCurrencyId === currencyId ||
            row.quoteCurrencyId === currencyId,
        )
        .map((row) => (
          <article
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm"
          >
            <div>
              <strong>
                {code(row.baseCurrencyId)} / {code(row.quoteCurrencyId)} ·{" "}
                {row.provider}
              </strong>
              <p>
                {row.intervalSeconds} {ru ? "с" : "s"} ·{" "}
                {row.enabled
                  ? ru
                    ? "Включён"
                    : "Enabled"
                  : ru
                    ? "Отключён"
                    : "Disabled"}
              </p>
            </div>
            {row.through && (
              <p className="text-sm">
                {ru ? "Наблюдения загружены по" : "Coverage through"}{" "}
                {new Date(row.through).toLocaleString(language)}
              </p>
            )}
            {row.pendingThrough && (
              <p className="text-sm">
                {ru ? "Идёт загрузка по" : "Loading through"}{" "}
                {new Date(row.pendingThrough).toLocaleString(language)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                className="w-fit rounded-md border px-3 py-2"
                onClick={() => setEdit(row)}
              >
                {ru ? "Изменить" : "Edit"}
              </Button>
              <Button
                variant="ghost"
                className="w-fit rounded-md border px-3 py-2"
                disabled={pendingId === row.id}
                onClick={() => void refresh(row.id)}
              >
                {ru ? "Загрузить курс" : "Fetch rate"}
              </Button>
              <Button
                variant="ghost"
                className="w-fit rounded-md border px-3 py-2"
                onClick={() => setChart(row)}
              >
                {ru ? "История" : "History"}
              </Button>
            </div>
          </article>
        ))}
      {message && (
        <p role="status" className="break-words">
          {message}
        </p>
      )}
      <SourceForm
        key={`form-${edit?.id ?? "new"}`}
        source={edit}
        currencyId={currencyId}
        subjectId={subjectId}
        currencies={currencies}
        language={language}
        onMessage={setMessage}
        done={() => {
          setEdit(null);
          void reading.refetch();
          void pairs.refetch();
        }}
      />
      {chart && (
        <Candles
          key={`history-${chart.id}`}
          source={chart}
          subjectId={subjectId}
          language={language}
        />
      )}
    </details>
  );
}
function SourceForm({
  subjectId,
  currencies,
  source,
  language,
  currencyId,
  onMessage,
  done,
}: {
  subjectId: string;
  currencies: IWalletOverview["currencies"];
  source: Source | null;
  currencyId?: string;
  language: string;
  onMessage: (message: string) => void;
  done: () => void;
}) {
  const ru = language === "ru";
  const scheduleId = useId();
  const providersId = useId();
  const [base, setBase] = useState(
      source?.baseCurrencyId ?? currencyId ?? currencies[0]?.id ?? "",
    ),
    [quote, setQuote] = useState(
      source?.quoteCurrencyId ??
        currencies.find((c) => c.id !== (currencyId ?? currencies[0]?.id))
          ?.id ??
        "",
    );
  const [provider, setProvider] = useState(source?.provider ?? ""),
    [interval, setInterval] = useState(
      String(source?.intervalSeconds ?? 86400),
    ),
    [enabled, setEnabled] = useState(source?.enabled ?? false),
    [busy, setBusy] = useState(false);
  const options = currencies.map((c) => ({ value: c.id, label: c.code }));
  async function save() {
    setBusy(true);
    onMessage("");
    try {
      await api.walletCommand({
        id: subjectId,
        data: provider.trim()
          ? {
              operation: "rateSource",
              baseCurrencyId: base,
              quoteCurrencyId: quote,
              provider: provider.trim(),
              enabled,
              intervalSeconds: Number(interval),
            }
          : {
              operation: "registerPair",
              baseCurrencyId: base,
              quoteCurrencyId: quote,
            },
      });
      onMessage(
        provider.trim()
          ? ru
            ? "Источник сохранён."
            : "Source saved."
          : ru
            ? "Пара зарегистрирована."
            : "Pair registered.",
      );
      done();
    } catch (e) {
      onMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h3 className="font-semibold sm:col-span-2">
        {source
          ? ru
            ? "Настройки источника"
            : "Edit rate source"
          : ru
            ? "Добавить пару или источник"
            : "Add a pair or rate source"}
      </h3>
      <label>
        {ru ? "Базовая валюта" : "Base currency"}
        <Select
          ui="shadcn"
          aria-label={ru ? "Базовая валюта" : "Base currency"}
          value={base}
          onValueChange={(v) => {
            setBase(v);
            if (quote === v)
              setQuote(currencies.find((c) => c.id !== v)?.id ?? "");
          }}
          options={options}
          disabled={!!source || !!currencyId}
        />
      </label>
      <label>
        {ru ? "Валюта цены" : "Quote currency"}
        <Select
          ui="shadcn"
          aria-label={ru ? "Валюта цены" : "Quote currency"}
          value={quote}
          onValueChange={setQuote}
          options={options.filter((o) => o.value !== base)}
          disabled={!!source}
        />
      </label>
      <label>
        {source
          ? ru
            ? "Поставщик курсов"
            : "Rate provider"
          : ru
            ? "Поставщик курсов (необязательно)"
            : "Rate provider (optional)"}
        <input
          list={providersId}
          placeholder="simulated"
          className="h-11 w-full rounded-md border px-3"
          value={provider}
          disabled={!!source}
          onChange={(e) => setProvider(e.target.value)}
        />
        <datalist id={providersId}>
          <option value="simulated" />
        </datalist>
      </label>
      {provider.trim() && (
        <>
          <label>
            {ru ? "Интервал, секунд" : "Interval, seconds"}
            <input
              required
              type="number"
              min="60"
              className="h-11 w-full rounded-md border px-3"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
            />
          </label>
          <label htmlFor={scheduleId} className="flex items-center gap-2">
            <Checkbox
              id={scheduleId}
              checked={enabled}
              onCheckedChange={(checked) => setEnabled(checked === true)}
            />
            {ru ? "Загружать по расписанию" : "Enable scheduled loading"}
          </label>
        </>
      )}
      <Button
        variant="ghost"
        className="w-fit rounded-md bg-[#173b26] px-4 py-2 text-white"
        disabled={busy || base === quote || !quote}
      >
        {provider.trim()
          ? ru
            ? "Сохранить источник"
            : "Save source"
          : ru
            ? "Зарегистрировать пару"
            : "Register pair"}
      </Button>
    </form>
  );
}
function Candles({
  subjectId,
  source,
  language,
}: {
  subjectId: string;
  source: Source;
  language: string;
}) {
  const ru = language === "ru";
  const [range] = useState(() => {
    const until = new Date();
    until.setUTCHours(24, 0, 0, 0);
    const from = new Date(until);
    from.setUTCDate(from.getUTCDate() - 30);
    return { from: from.toISOString(), to: until.toISOString() };
  });
  const reading = api.walletRead({
    id: subjectId,
    data: {
      operation: "candles",
      baseCurrencyId: source.baseCurrencyId,
      pairId: source.pairId,
      provider: source.provider,
      priceKind: "reference",
      ...range,
      limit: 31,
    },
  });
  return (
    <section>
      <h3 className="font-semibold">
        {ru ? "Дневные курсы за 30 дней" : "Daily rates over 30 days"}
      </h3>
      {reading.isError ? (
        <p role="alert">
          {ru ? "Не удалось загрузить историю." : "Could not load history."}
        </p>
      ) : reading.data?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {(ru
                  ? ["Дата", "Открытие", "Максимум", "Минимум", "Закрытие"]
                  : ["Date", "Open", "High", "Low", "Close"]
                ).map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reading.data.map((row) => (
                <tr key={row.day}>
                  {[row.day, row.open, row.high, row.low, row.close].map(
                    (s, i) => (
                      <td key={i} className="p-2">
                        {s}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{ru ? "Наблюдений пока нет." : "No observations yet."}</p>
      )}
    </section>
  );
}
