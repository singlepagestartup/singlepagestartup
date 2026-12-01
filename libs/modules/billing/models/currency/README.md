# Billing Currency Model

## Purpose

Currencies define symbols, titles, and default settings used across billing flows.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `isDefault`: marks the default currency.
- `symbol`: currency symbol.
- `title`: display title.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.
- `minorUnitDigits`: optional configured decimal precision, from zero to eighteen.

The public SDK model exports `currencyPrecision(currency)`. It accepts a slug
or a record with `slug` and optional `minorUnitDigits`. Unconfigured currencies
use two decimal places; Telegram Stars use zero. A provider may support fewer
places than the currency configuration and rejects an unrepresentable amount.

## Scheduled rate imports

A permanent pair records how many units of the quote currency equal one unit of the base. Registering the currencies in the opposite order reuses the pair. Each source retains the direction it actually observed.

An administrator opens **Billing → Currency pairs and rates** to manage all sources, or opens a Currency to see both incoming and outgoing sources. The administrator configures a source with the base and quote currency IDs, provider, polling interval in seconds and enabled flag. Each direction and provider has its own schedule and cursor. The default interval is 86,400 seconds and the minimum is 60. New schedules start disabled. The original `rateProvider`, `rateQuoteCurrencyId`, `rateFetchEnabled` and `rateFetchIntervalSeconds` fields still configure the currency’s original schedule.

Agent cron polls each due source. A source may publish at a different interval. The simulator emits one observation per UTC hour. A successful import commits its observations and cursor together. A failed import retains the prior cursor. After downtime each pass covers up to 31 days. The operator’s manual refresh uses the same service and respects the enabled flag. A historical refresh accepts an explicit past interval of up to 31 days and preserves the scheduled cursor.

Read reference observations through the existing Currency SDK. The query includes `from`, excludes `to` and returns up to 1,000 observations in chronological order. Rates are decimal strings.

```ts
await api.rateHistory({
  id: usdId,
  params: { quoteCurrencyId: rubId, provider, from, to, limit: 100 },
});

await api.dailyCandles({
  id: usdId,
  params: {
    pairId, provider, priceKind: "reference",
    from: "2026-03-01T00:00:00Z", to: "2026-04-01T00:00:00Z",
  },
});
```

The candle query accepts UTC midnight boundaries. Each row gives the UTC date, first, highest, lowest and last observed rate and observation count. A missing date has no observations. A day with one observation has four identical prices. A late observation changes the candle for its original day. Use `bid` or `ask` to read those series separately. Ecommerce publishes the executable prices in the bank’s offer versions.

### Adding a source

Implement `ICurrencyRateSource.fetchRates(request, signal)` and register the adapter under its name in the Startup Currency service's `rateSources` getter. Preserve inherited sources with `new Map([...super.rateSources, ["provider-name", adapter]])`. The request identifies both currencies, their direction and the time window. Return positive decimal strings and the provider's observation times in `(from, to]`. An empty array records a successful check with no new observations. Pass the second argument, the abort signal, to the network client. The service validates and persists observations and advances the checkpoint atomically. [Source contract](sdk/model/src/lib/rates.ts) · [Test source](backend/app/api/src/lib/service/singlepage/simulated-rate-source.ts) · [Observation storage](../../relations/currencies-to-currencies/README.md).

## Variants

- `default`: renders the currency symbol in a simple block.
- `symbol`: symbol-only display (same output as default).
- `toggle-group-default`: toggle-group selector for choosing a currency by symbol.
- `find`: data-fetch wrapper for querying currencies.
- `admin-form`: admin create/edit form for currency fields.
- `admin-select-input`: admin select input for choosing a currency.
- `admin-table`: admin table listing currencies.
- `admin-table-row`: admin row showing title, symbol, slug, and variant.
