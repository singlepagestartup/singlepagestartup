/** A source returns its own observations in the interval (from, to]. */
export interface ICurrencyRateRequest {
  baseCurrencyId: string;
  quoteCurrencyId: string;
  baseCurrencySlug: string;
  quoteCurrencySlug: string;
  provider: string;
  from: Date;
  to: Date;
  intervalSeconds: number;
}

export type ICurrencyPriceKind = "reference" | "bid" | "ask";

export interface ICurrencyRateObservation {
  priceKind?: ICurrencyPriceKind;
  observedAt: Date;
  rate: string;
}

export interface ICurrencyRateSource {
  /** Network adapters forward the deadline signal to their HTTP client. */
  fetchRates(
    request: ICurrencyRateRequest,
    signal?: AbortSignal,
  ): Promise<ICurrencyRateObservation[]>;
}

export interface ICurrencyRateRefreshResult {
  status: "imported" | "disabled" | "not-due" | "busy";
  inserted: number;
}

/** History uses the interval [from, to). Timestamps include a UTC offset. */
export interface ICurrencyRateHistoryQuery {
  quoteCurrencyId: string;
  provider: string;
  from: string;
  to: string;
  limit?: number;
}

export interface ICurrencyRateHistoryEntry {
  observedAt: string;
  rate: string;
}

export interface IRateSourceSettings {
  baseCurrencyId: string;
  quoteCurrencyId: string;
  provider: string;
  enabled: boolean;
  intervalSeconds: number;
}
export interface IDailyCandleQuery {
  pairId: string;
  baseCurrencyId: string;
  provider: string;
  priceKind: ICurrencyPriceKind;
  from: string;
  to: string;
  limit?: number;
}
export interface IDailyCandle {
  day: string;
  open: string;
  high: string;
  low: string;
  close: string;
  count: number;
}
