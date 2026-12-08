import {
  customerPaysForWork,
  stageCompletionCondition,
  stageWorkCapabilities,
  stageWorkFunding,
  stageWorkModelSelection,
  type IFunnelDefinition,
  type IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import {
  formatWalletTokens,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_MODEL_LABEL,
} from "@sps/shared-utils";
import {
  storefrontConsultationPrefix,
  readStorefrontOrderCallback,
  storefrontOrderCallbackPrefix,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  ICustomerWorkRate,
  ICustomerWorkModelRate,
  ICustomerWorkTariff,
} from "@sps/rbac/models/subject/sdk/model";
import Decimal from "decimal.js";
import type { IWorkFunding } from "@sps/crm/models/funnel/sdk/model";
import type { IOfferWorkTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IProviderTerms } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { WorkRate } from "../../billing/work-rate";

export type TCustomerWorkReplyFailure =
  "wallet-balance" | "attachment" | "prepare";

export function customerWorkReplyFailureText(
  reason: TCustomerWorkReplyFailure,
  russian: boolean,
  currency?: string,
  rejectedFile?: { name: string; model: string },
) {
  if (reason === "wallet-balance") {
    const url = new URL(
      `/${russian ? "ru" : "en"}/rbac/subjects/wallets`,
      NEXT_PUBLIC_HOST_SERVICE_URL,
    );
    const code = currency?.toUpperCase();
    if (code && /^[A-Z0-9]{1,12}$/.test(code)) {
      return russian
        ? `Не хватает ${code}, чтобы зарезервировать оплату ответа. Откройте [кошельки](${url}), пополните счёт в ${code} или обменяйте валюту. Затем отправьте запрос ещё раз.`
        : `There isn’t enough ${code} to reserve payment for this reply. Open [Wallets](${url}), add funds to your ${code} account or exchange currency. Then send your request again.`;
    }
    return russian
      ? `Для ответа не хватает средств в валюте заказа. Откройте [кошельки](${url}), пополните счёт и отправьте запрос ещё раз.`
      : `There are insufficient funds in the order currency for this reply. Open [Wallets](${url}), add funds and send your request again.`;
  }
  if (reason === "attachment") {
    if (rejectedFile) {
      const name = rejectedFile.name
        .split(/[\\/]/u)
        .at(-1)
        ?.replace(/[`\p{Cc}\p{Cf}]/gu, "")
        .trim()
        .slice(0, 200);
      const model = rejectedFile.model
        .replace(/[`\p{Cc}\p{Cf}]/gu, "")
        .trim()
        .slice(0, 200);
      if (name && model) {
        return russian
          ? `Модель \`${model}\` не смогла прочитать файл \`${name}\`. Отправьте файл в другом формате или выберите другую модель.`
          : `The model \`${model}\` couldn’t read \`${name}\`. Send the file in another format or choose another model.`;
      }
    }
    return russian
      ? "Не удалось прочитать вложение. Отправьте файл в другом формате или выберите другую модель."
      : "I couldn’t read the attachment. Send the file in another format or choose another model.";
  }
  return russian
    ? "Не удалось подготовить ответ. Отправьте сообщение ещё раз."
    : "I couldn’t prepare a reply. Please send your message again.";
}

export function isOrderPaymentStatusMessage(text: string) {
  return [
    /\b(?:payment status|(?:what is|what's) the status|status of (?:my |the )?payment)\b/iu,
    /\b(?:(?:already|just|i(?:'ve| have)?) paid|(?:did|has) (?:my |the )?payment|payment (?:received|confirmed))\b/iu,
    /(?:статус (?:оплаты|плат[её]жа)|какой (?:сейчас )?статус)/iu,
    /(?:^|\s)(?:оплатил[аи]?|заплатил[аи]?)(?=$|[\s,!.?])/iu,
    /(?:(?:прош[её]л|подтвержд[её]н) (?:ли )?плат[её]ж|оплата (?:прошла|подтверждена)|плат[её]ж (?:прош[её]л|подтвержд[её]н))/iu,
  ].some((expression) => expression.test(text));
}

export function isStorefrontConsultation(task: { openingKey?: string | null }) {
  return task.openingKey?.startsWith(storefrontConsultationPrefix) === true;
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
  workTariff?: IOfferWorkTariff;
  fixedPrice?: true;
}

export function usesPlatformWorkPricing(funding: ICustomerWorkFunding) {
  return funding.multiplier !== undefined || Boolean(funding.workTariff);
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
  pricing: { currencyId: string },
) {
  const customerStages: IFunnelStage[] = [];
  for (const stage of definition.stages) {
    if (stage.archived || (stage.behavior && !stage.defaultAssigneeSubjectId)) {
      continue;
    }
    const funding = stageWorkFunding(definition, stage);
    if (!customerPaysForWork(funding)) {
      continue;
    }
    if (!funding.orderFormula || funding.currencyId !== pricing.currencyId) {
      return undefined;
    }
    customerStages.push(stage);
  }
  return customerStages.length ? customerStages : undefined;
}

export function fixedWorkFundingRequired(definition: IFunnelDefinition) {
  return definition.stages.some((stage) => {
    if (stage.archived || stage.behavior || !stage.defaultAssigneeSubjectId)
      return false;
    const requiresModel =
      stage.output === "image" ||
      stage.output === "pdf" ||
      stage.actions.some((action) => action.evidence?.includes("model-result"));
    if (!requiresModel) return false;
    const funding = stageWorkFunding(definition, stage);
    return (
      !funding ||
      (funding.maxRunAmount !== undefined &&
        new Decimal(funding.maxRunAmount).isZero()) ||
      (funding.payer === "customer" &&
        funding.multiplier !== undefined &&
        new Decimal(funding.multiplier).isZero())
    );
  });
}

export function supportsOrderPricing(
  definition: IFunnelDefinition,
  tariff?: IOfferWorkTariff,
) {
  if (tariff) {
    return Boolean(meteredOrderStages(definition, tariff));
  }
  return (
    !fixedWorkFundingRequired(definition) &&
    definition.stages.every(
      (stage) =>
        stage.archived ||
        !customerPaysForWork(stageWorkFunding(definition, stage)),
    )
  );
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

export function workTariff(
  rates: ICustomerWorkRate[],
  { slug, symbol }: NonNullable<ICustomerWorkTariff["currency"]>,
): ICustomerWorkTariff {
  const distinct = new Map<string, ICustomerWorkModelRate>();
  for (const rate of rates) {
    const perToken = (usd: string) =>
      WorkRate.workCharge(usd, rate).div(1_000_000).toFixed();
    const item: ICustomerWorkModelRate = {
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
  return { currency: { slug, symbol }, rates: Array.from(distinct.values()) };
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

export function catalogUsagePriceLabel(tariff?: ICustomerWorkTariff) {
  const currency = tariff?.currency;
  const rates = tariff?.rates.filter(
    ({ capability }) => capability === "text" || capability === "image",
  );
  if (!currency || !rates?.length) {
    return {
      ru: "Оплата по расходу токенов. Текущая ставка недоступна.",
      en: "Usage-based. Current rates are unavailable.",
    };
  }
  const input = rates.map(({ input }) => new Decimal(input).times(1_000_000));
  const output = rates.flatMap(({ output }) =>
    output === undefined ? [] : [new Decimal(output).times(1_000_000)],
  );
  const unit = currency.symbol || currency.slug.toUpperCase();
  const display = (value: Decimal, language: "en" | "ru") => {
    const rounded = value.toSignificantDigits(8);
    return `${rounded.eq(value) ? "" : "≈ "}${catalogNumber(rounded, language)}`;
  };
  const range = (values: Decimal[], language: "en" | "ru") => {
    const min = display(Decimal.min(...values), language);
    const max = display(Decimal.max(...values), language);
    return min === max ? min : `${min}–${max}`;
  };
  const outputRu = output.length
    ? `, ответ — ${range(output, "ru")} ${unit}`
    : "";
  const outputEn = output.length
    ? ` and ${range(output, "en")} ${unit} for output`
    : "";
  return {
    ru: `По расходу. За 1 млн токенов модели запрос стоит ${range(input, "ru")} ${unit}${outputRu}. Для кэша и дополнительных операций действуют свои ставки.`,
    en: `Usage-based. Per 1 million model tokens, ${range(input, "en")} ${unit} for input${outputEn}. Cache and additional operations have their own rates.`,
  };
}

export interface ICustomerWorkStageRates {
  stage: IFunnelStage;
  rates: ICustomerWorkRate[];
}

export function customerWorkRateNotice(input: {
  stage: IFunnelStage;
  initial: boolean;
  rates: ICustomerWorkRate[];
  orderStages?: ICustomerWorkStageRates[];
  currency: NonNullable<ICustomerWorkTariff["currency"]>;
  requestReserve?: string;
  requestMaximum?: string;
  taskMaximum?: string;
}) {
  const {
    stage,
    initial,
    rates,
    orderStages,
    currency,
    requestReserve,
    requestMaximum,
    taskMaximum,
  } = input;
  const ru = /\p{Script=Cyrillic}/u.test(stage.name);
  const unit = currency.symbol || currency.slug.toUpperCase();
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
    const exact = new Decimal(value).times(1_000_000);
    const rounded = exact.toSignificantDigits(8);
    return `${rounded.eq(exact) ? "" : "≈ "}${amount(rounded.toFixed())}`;
  };
  const stageRates = ({
    stage: ratedStage,
    rates: modelRates,
  }: ICustomerWorkStageRates) => {
    const reasoning = stageWorkModelSelection(ratedStage, "text")?.reasoning;
    return workTariff(modelRates, currency).rates.map((rate) => {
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
  };
  const detail =
    orderStages && orderStages.length > 1
      ? orderStages.flatMap((entry) => [
          entry.stage.name,
          ...stageRates(entry),
          "",
        ])
      : stageRates(orderStages?.[0] ?? { stage, rates });
  const intro = initial
    ? ru
      ? "Здравствуйте! Помогу разобраться с задачей и подготовить результат. Расскажите, чем занимается ваш бизнес, что вы предлагаете и кому. Пришлите ссылку на сайт или приложите материалы, если они есть."
      : "Hello! I’ll help you clarify the task and prepare the result. Tell me about your business, what you offer, and who you serve. Share your website or attach any materials you already have."
    : ru
      ? `Продолжаю работу. Следующий этап — «${stage.name}».`
      : `The next stage is “${stage.name}”.`;
  const tariff = ru
    ? `Тариф за 1 млн токенов модели в ${unit}`
    : `Rate per 1 million model tokens in ${unit}`;
  let reserve = requestReserve
    ? ru
      ? `Перед ответом на вашем счёте резервируется ${amount(requestReserve)} ${unit}. После ответа магазин спишет стоимость выполненной работы и освободит остаток резерва. Если работа стоит дороже, спишется полная сумма.`
      : `Before each reply, your wallet holds ${amount(requestReserve)} ${unit}. After the reply, the store charges the actual cost and releases any unused funds. The charge can exceed the hold.`
    : "";
  if (requestReserve && orderStages) {
    reserve = ru
      ? `На время обработки каждого обращения резервируется ${amount(requestReserve)} ${unit}. После оплачиваемых шагов магазин спишет стоимость работы по указанным ставкам и освободит остаток резерва. Итоговое списание может превысить резерв.`
      : `Your wallet holds ${amount(requestReserve)} ${unit} for each request. When the paid steps finish, the store charges for the work at the listed rates and releases the rest of the hold. The charge can exceed the hold.`;
  }
  const cap = requestMaximum
    ? ru
      ? `За одно обращение — до ${amount(requestMaximum)} ${unit}.`
      : `Up to ${amount(requestMaximum)} ${unit} per request.`
    : "";
  const budget = taskMaximum
    ? ru
      ? `За всю работу по задаче — до ${amount(taskMaximum)} ${unit}.`
      : `Up to ${amount(taskMaximum)} ${unit} for the whole task.`
    : "";
  let consent = ru
    ? "Подтвердите тариф. С кошелька спишется стоимость токенов и операций, которые понадобятся для ответа."
    : "Approve the rate to continue. Your wallet pays for the tokens and operations used for the reply.";
  if (orderStages) {
    consent = ru
      ? "Выберите USD-кошелёк и подтвердите тариф для оплачиваемых этапов заказа."
      : "Choose a USD wallet and approve the rates for the paid stages of the order.";
  }
  return {
    text: [
      orderStages ? undefined : intro,
      tariff,
      detail.join("\n").trim(),
      reserve,
      cap,
      budget,
      consent,
    ]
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
