import type {
  ICustomerWorkModelRate,
  ICustomerWorkTariff,
} from "@sps/rbac/models/subject/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_MODEL_LABEL,
} from "@sps/shared-utils";
import Decimal from "decimal.js";

export interface IWorkTokenTariffProps {
  tariff: ICustomerWorkTariff;
  language: string;
  compact?: boolean;
}

export function WorkTokenTariff({
  tariff,
  language,
  compact,
}: IWorkTokenTariffProps) {
  const ru = language === "ru";
  const title = ru
    ? "Тариф за 1 млн токенов модели"
    : "Rate per 1 million model tokens";
  const currency =
    tariff.currency?.slug.toUpperCase() || tariff.currency?.symbol;
  const models = tariff.rates.filter(
    ({ capability }) => capability === "text" || capability === "image",
  );
  const tools = tariff.rates.filter(
    ({ capability }) => capability !== "text" && capability !== "image",
  );
  const cachedModels = models.filter(
    ({ cachedInput, cacheWrite }) =>
      cachedInput !== undefined || cacheWrite !== undefined,
  );
  const labels = {
    embedding: ru ? "Поиск по материалам" : "Knowledge search",
    decision: ru ? "Выбор действия" : "Routing",
    compression: ru ? "Сжатие истории чата" : "Chat history compression",
    vision: ru ? "Анализ изображений" : "Image analysis",
    transcription: ru ? "Расшифровка аудио" : "Audio transcription",
  };
  const modelName = ({ model }: ICustomerWorkModelRate) =>
    model === OPEN_AI_STAGE_TEXT_DEFAULT.modelId
      ? OPEN_AI_STAGE_TEXT_MODEL_LABEL
      : model;
  const input = ru ? "Вход (запрос)" : "Input (request)";
  const output = ru ? "Выход (ответ)" : "Output (response)";

  function row(label: string, amount: string | undefined) {
    if (amount === undefined) return null;
    const value = new Decimal(amount).times(1_000_000);
    const display =
      tariff.currency?.slug === "usd"
        ? value.toDecimalPlaces(8, Decimal.ROUND_HALF_UP)
        : value.toSignificantDigits(8);
    const approximate = !display.eq(value);
    return (
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <dt>{label}</dt>
        <dd
          className="font-medium tabular-nums text-foreground [overflow-wrap:anywhere]"
          title={
            approximate
              ? formatCurrencyAmount(value.toFixed(), language)
              : undefined
          }
        >
          {approximate ? "≈ " : ""}
          {formatCurrencyAmount(display.toFixed(), language)}
        </dd>
      </div>
    );
  }

  return (
    <section
      aria-label={title}
      className={
        compact ? "space-y-2" : "space-y-3 rounded-xl border border-border p-3"
      }
    >
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        {currency && (
          <p className="text-xs text-muted-foreground">
            {ru ? "Валюта оплаты" : "Payment currency"} — {currency}
          </p>
        )}
        {tariff.reserveUsd && (
          <p className="text-xs text-muted-foreground">
            {ru ? "Резерв перед каждым обращением" : "Hold before each request"}{" "}
            — {formatCurrencyAmount(tariff.reserveUsd, language)} USD
          </p>
        )}
      </div>
      {models.map((rate) => (
        <div key={`${rate.capability}:${rate.model}`} className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">
            {modelName(rate)}
          </p>
          <dl className="space-y-1 text-sm text-muted-foreground">
            {row(input, rate.input)}
            {row(output, rate.output)}
          </dl>
        </div>
      ))}
      {cachedModels.length > 0 || tools.length > 0 ? (
        <details className="space-y-2 border-t border-border pt-2">
          <summary className="cursor-pointer text-xs font-medium">
            {ru
              ? "Кэш и дополнительные операции"
              : "Cache and additional operations"}
          </summary>
          {cachedModels.map((rate) => (
            <div
              key={`${rate.capability}:${rate.model}`}
              className="space-y-1 text-xs"
            >
              {models.length > 1 ? (
                <p className="font-medium">{modelName(rate)}</p>
              ) : null}
              <dl className="space-y-1 text-muted-foreground">
                {row(ru ? "Вход из кэша" : "Cached input", rate.cachedInput)}
                {row(ru ? "Запись в кэш" : "Cache write", rate.cacheWrite)}
              </dl>
            </div>
          ))}
          {tools.map((rate) => {
            const label = labels[rate.capability as keyof typeof labels];
            const toolInput =
              rate.capability === "embedding"
                ? ru
                  ? "Поисковый запрос"
                  : "Search query"
                : input;
            return (
              <div
                key={`${rate.capability}:${rate.model}`}
                className="space-y-1 text-xs"
              >
                <p className="font-medium">{label}</p>
                <dl className="space-y-1 text-muted-foreground">
                  {row(toolInput, rate.input)}
                  {row(output, rate.output)}
                </dl>
              </div>
            );
          })}
        </details>
      ) : null}
    </section>
  );
}
