import {
  stageCompletionCondition,
  stageWorkCapabilities,
  stageWorkFunding,
  stageWorkModelSelection,
  type IFunnelDefinition,
  type IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import {
  formatWalletTokens,
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_MODEL_LABEL,
} from "@sps/shared-utils";
import {
  agentServicesConsultationPrefix,
  readStorefrontOrderCallback,
  storefrontOrderCallbackPrefix,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  ICustomerWorkRate,
  ICustomerWorkTokenRate,
  ICustomerWorkTokenTariff,
} from "@sps/rbac/models/subject/sdk/model";
import Decimal from "decimal.js";
import type { IWorkFunding } from "@sps/crm/models/funnel/sdk/model";
import type { IOfferWorkTokenTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IProviderTerms } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { TokenTopupRate } from "../../billing/token-topup-rate";

export function isStorefrontConsultation(task: { openingKey?: string | null }) {
  return task.openingKey?.startsWith(agentServicesConsultationPrefix) === true;
}

export function storefrontOrderReference(productId: string) {
  return `[[storefront-order:${productId}]]`;
}

export function readStorefrontOrderReply(reply: string) {
  if (!reply.includes("[[storefront")) {
    return { text: reply, productIds: [] };
  }
  const footer = reply.match(
    /(?:^|\n)(?:[ \t]*\[\[storefront-order:[^\[\]\r\n]*\]\][ \t]*(?:\r?\n|$))+\s*$/u,
  )?.[0];
  const productIds = new Set<string>();
  for (const [, value] of footer?.matchAll(
    /\[\[storefront-order:([^\[\]\r\n]*)\]\]/gu,
  ) ?? []) {
    const id = readStorefrontOrderCallback(
      `${storefrontOrderCallbackPrefix}${value}`,
    );
    if (id) {
      productIds.add(id);
    }
  }
  const text = reply
    .replace(/`*\[\[storefront-order:[^\]\r\n]*(?:\]\]{1,2}`*|$)/gmu, "")
    .replace(/`*\[\[storefront[-a-z]*:?$/gimu, "")
    .trim();
  return { text, productIds: [...productIds] };
}

export interface ICustomerWorkFunding extends IWorkFunding {
  workTokenTariff?: IOfferWorkTokenTariff;
}

export function usesPlatformWorkPricing(funding: ICustomerWorkFunding) {
  return funding.multiplier !== undefined || Boolean(funding.workTokenTariff);
}

interface IWorkRateBinding {
  model: string;
  provider: ICustomerWorkRate["provider"];
  terms: IProviderTerms;
}

export function assertApprovedWorkRate(
  rates: ICustomerWorkRate[] | undefined,
  capability: ICustomerWorkRate["capability"],
  { model, provider, terms }: IWorkRateBinding,
) {
  const approved = rates?.find(
    (rate) =>
      rate.capability === capability &&
      rate.model === model &&
      rate.provider === provider,
  );
  if (
    !approved ||
    Object.entries(terms).some(
      ([key, value]) => approved[key as keyof IProviderTerms] !== value,
    )
  ) {
    throw new Error(
      "Payment required. The customer must approve the current stage rate",
    );
  }
}

export function meteredOrderStages(
  definition: IFunnelDefinition,
  pricing: { currencyId: string; multiplier?: string },
) {
  const stages = definition.stages.filter(({ archived }) => !archived);
  const funded = stages.every((stage) => {
    const funding = stageWorkFunding(definition, stage);
    return (
      funding?.payer === "customer" &&
      (pricing.multiplier === undefined
        ? funding.orderFormula
        : funding.multiplier === pricing.multiplier) &&
      funding.currencyId === pricing.currencyId
    );
  });
  if (
    funded &&
    (pricing.multiplier === undefined ||
      stages.some(({ resultPricing }) => resultPricing?.kind === "work-tokens"))
  ) {
    return stages;
  }
  return undefined;
}

export function customerWorkRateCapabilities(
  definition: Pick<IFunnelDefinition, "progression">,
  stage: IFunnelStage,
) {
  const required = new Set(stageWorkCapabilities(stage));
  if (definition.progression === "linear" && stageCompletionCondition(stage)) {
    required.add("decision");
  }
  return required;
}

export function workTokenTariff(
  rates: ICustomerWorkRate[],
): ICustomerWorkTokenTariff {
  const distinct = new Map<string, ICustomerWorkTokenRate>();
  for (const rate of rates) {
    const perToken = (usd: string) =>
      TokenTopupRate.workCharge(usd, rate).div(1_000_000).toFixed();
    const item: ICustomerWorkTokenRate = {
      capability: rate.capability,
      model: rate.model,
      input: perToken(rate.inputUsdPerMillion),
      output:
        rate.capability === "embedding"
          ? undefined
          : perToken(rate.outputUsdPerMillion),
      cachedInput:
        rate.cachedInputUsdPerMillion === undefined
          ? undefined
          : perToken(rate.cachedInputUsdPerMillion),
      cacheWrite:
        rate.cacheWriteUsdPerMillion === undefined
          ? undefined
          : perToken(rate.cacheWriteUsdPerMillion),
    };
    distinct.set(JSON.stringify(item), item);
  }
  return { rates: Array.from(distinct.values()) };
}

function catalogNumber(amount: Decimal, language: "en" | "ru") {
  const text = amount.toFixed();
  if (language === "ru") {
    return text.replace(".", ",");
  }
  return text;
}

export function catalogFixedPriceLabel(
  quotes: {
    quote: { amount: string | null; issues: readonly unknown[] };
    currency: { slug: string; symbol: string; title: string };
  }[],
) {
  const ru: string[] = [];
  const en: string[] = [];
  for (const { quote, currency } of quotes) {
    if (quote.amount === null || quote.issues.length) {
      continue;
    }
    const amount = new Decimal(quote.amount);
    const symbol = currency.symbol || currency.title;
    const display = (language: "ru" | "en") =>
      currency.slug === "token"
        ? formatWalletTokens(amount, language, { approximate: true })
        : catalogNumber(amount, language);
    ru.push(`${display("ru")} ${symbol}`);
    en.push(`${display("en")} ${symbol}`);
  }
  if (!en.length) {
    return;
  }
  return { ru: ru.join(" / "), en: en.join(" / ") };
}

export function catalogUsagePriceLabel(tariff?: ICustomerWorkTokenTariff) {
  const rates = tariff?.rates.filter(
    ({ capability }) => capability === "text" || capability === "image",
  );
  if (!rates?.length) {
    return {
      ru: "Оплата по расходу токенов. Текущая ставка недоступна.",
      en: "Usage-based. Current rates are unavailable.",
    };
  }
  const input = rates.map(({ input }) => new Decimal(input).times(1000));
  const output = rates.flatMap(({ output }) =>
    output === undefined ? [] : [new Decimal(output).times(1000)],
  );
  const range = (values: Decimal[], language: "en" | "ru") => {
    const min = formatWalletTokens(Decimal.min(...values), language, {
      approximate: true,
    });
    const max = formatWalletTokens(Decimal.max(...values), language, {
      approximate: true,
    });
    return min === max ? min : `${min}–${max}`;
  };
  const outputRu = output.length ? `, ответ — ${range(output, "ru")} SPS` : "";
  const outputEn = output.length
    ? ` and ${range(output, "en")} SPS for output`
    : "";
  return {
    ru: `По расходу. За 1 000 токенов модели запрос стоит ${range(input, "ru")} SPS${outputRu}. Для кэша и дополнительных операций действуют свои ставки.`,
    en: `Usage-based. Per 1,000 model tokens, ${range(input, "en")} SPS for input${outputEn}. Cache and additional operations have their own rates.`,
  };
}

export function customerWorkRateNotice(input: {
  stage: IFunnelStage;
  initial: boolean;
  rates: ICustomerWorkRate[];
  currency: string;
  requestMaximum?: string;
  taskMaximum?: string;
}) {
  const { stage, initial, rates, currency, requestMaximum, taskMaximum } =
    input;
  const ru = /\p{Script=Cyrillic}/u.test(stage.name);
  const reasoning = stageWorkModelSelection(stage, "text")?.reasoning;
  const labels = {
    text: ru ? "Текст" : "Text",
    image: ru ? "Изображения" : "Images",
    embedding: ru ? "Поиск по материалам" : "Knowledge search",
    decision: ru ? "Проверка этапа" : "Stage check",
    compression: ru ? "Сжатие истории" : "History compression",
    vision: ru ? "Анализ изображений" : "Image analysis",
    transcription: ru ? "Расшифровка аудио" : "Audio transcription",
  };
  const amount = (value: string) => {
    const [integer, fraction] = value.split(".");
    const grouped = integer.replace(
      /\B(?=(\d{3})+(?!\d))/g,
      ru ? "\u00a0" : ",",
    );
    return fraction ? `${grouped}${ru ? "," : "."}${fraction}` : grouped;
  };
  const unitRate = (value: string) => {
    const exact = new Decimal(value);
    if (currency === "SPS") {
      return formatWalletTokens(exact.times(1000), ru ? "ru" : "en", {
        approximate: true,
      });
    }
    const rounded = exact.toSignificantDigits(8);
    return `${rounded.eq(exact) ? "" : "≈ "}${amount(rounded.toFixed())}`;
  };
  const detail = workTokenTariff(rates).rates.map((rate) => {
    const model =
      rate.model === OPEN_AI_STAGE_TEXT_DEFAULT.modelId
        ? OPEN_AI_STAGE_TEXT_MODEL_LABEL
        : rate.model;
    const effort =
      rate.capability === "text" && reasoning ? ` · ${reasoning}` : "";
    const inputs = [`${ru ? "вход" : "input"} ${unitRate(rate.input)}`];
    if (rate.output !== undefined) {
      inputs.push(`${ru ? "выход" : "output"} ${unitRate(rate.output)}`);
    }
    if (rate.cachedInput !== undefined) {
      inputs.push(
        `${ru ? "вход из кэша" : "cached input"} ${unitRate(rate.cachedInput)}`,
      );
    }
    if (rate.cacheWrite !== undefined) {
      inputs.push(
        `${ru ? "запись в кэш" : "cache write"} ${unitRate(rate.cacheWrite)}`,
      );
    }
    return `- ${labels[rate.capability]}, ${model}${effort} — ${inputs.join(", ")}`;
  });
  const intro = initial
    ? ru
      ? "Здравствуйте! Помогу разобраться с задачей и подготовить результат. Расскажите, чем занимается ваш бизнес, что вы предлагаете и кому. Пришлите ссылку на сайт или приложите материалы, если они есть."
      : "Hello! I’ll help you clarify the task and prepare the result. Tell me about your business, what you offer, and who you serve. Share your website or attach any materials you already have."
    : ru
      ? `Продолжаю работу. Следующий этап — «${stage.name}».`
      : `The next stage is “${stage.name}”.`;
  const unitRu = currency === "SPS" ? "1 000 токенов модели" : "1 токен модели";
  const unitEn = currency === "SPS" ? "1,000 model tokens" : "model token";
  const tariff = ru
    ? `Тариф за ${unitRu} в ${currency}`
    : `Rate per ${unitEn} in ${currency}`;
  const limit = (value: string) =>
    currency === "SPS"
      ? formatWalletTokens(new Decimal(value).ceil(), ru ? "ru" : "en")
      : amount(value);
  const cap = requestMaximum
    ? ru
      ? `За одно обращение — до ${limit(requestMaximum)} ${currency}.`
      : `Up to ${limit(requestMaximum)} ${currency} per request.`
    : "";
  const budget = taskMaximum
    ? ru
      ? `За всю работу по задаче — до ${limit(taskMaximum)} ${currency}.`
      : `Up to ${limit(taskMaximum)} ${currency} for the whole task.`
    : "";
  const consent = ru
    ? "Подтвердите тариф. С кошелька спишется стоимость токенов и операций, которые понадобятся для ответа."
    : "Approve the rate to continue. Your wallet pays for the tokens and operations used for the reply.";
  return {
    text: [intro, tariff, detail.join("\n"), cap, budget, consent]
      .filter(Boolean)
      .join("\n\n"),
    button: ru ? "Подтвердить тариф" : "Approve rate",
  };
}

export function criteria(fields: Record<string, string | boolean>) {
  return {
    params: {
      filters: {
        and: Object.entries(fields).map(([column, value]) => ({
          column,
          method: "eq" as const,
          value,
        })),
      },
    },
  };
}

export function inIds(
  column: string,
  values: Iterable<string>,
  fields: Record<string, string | boolean> = {},
) {
  return {
    params: {
      filters: {
        and: [
          ...criteria(fields).params.filters.and,
          { column, method: "inArray" as const, value: [...new Set(values)] },
        ],
      },
    },
  };
}
