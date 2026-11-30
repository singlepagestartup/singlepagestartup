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
- `minorUnitDigits`: optional configured decimal precision, from zero to eight.

The public SDK model exports `currencyPrecision(currency)`. It accepts a slug
or a record with `slug` and optional `minorUnitDigits`. Unconfigured currencies
use two decimal places; Telegram Stars use zero. A provider may support fewer
places than the currency configuration and rejects an unrepresentable amount.

## Scheduled rate imports

The currency being edited is the base. Choose a quote currency to express the value of one base unit. For example, configure USD with RUB as its quote to collect rubles per dollar. Both admin currency forms expose these settings at creation and on later edits.

| Field | Meaning |
| --- | --- |
| `rateFetchEnabled` | Enables collection for this currency. Defaults to false, including for currencies created before the migration. |
| `rateQuoteCurrencyId` | ID of the other currency in the pair. Required when collection is enabled. |
| `rateProvider` | Registered source name. Select or enter `simulated` for repeatable test data. |
| `rateFetchIntervalSeconds` | Time between scheduled imports. Defaults to 86400 seconds (one day). The minimum is 60 seconds. |

Agent cron checks for due currencies on its existing minute tick. A currency is eligible on the first tick at or after its interval elapses. With a one-day interval a run can import all observations for the elapsed day. The simulator publishes one observation each UTC hour and needs no network access. Turning collection off preserves the history. A failed import keeps its previous checkpoint for retry.

The operator can also request one refresh with the server Currency SDK. Call `api.refreshRates({ id, options: { headers: { "X-RBAC-SECRET-KEY": operatorKey } } })` from trusted server code. Read observations with `api.rateHistory({ id, params: { quoteCurrencyId, provider, from, to, limit } })` in the server SDK or the corresponding client hook. The read window includes `from` and excludes `to`. Dates carry a timezone. The response is ordered by observation time, with up to 1000 rows and each rate represented by a decimal string.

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
