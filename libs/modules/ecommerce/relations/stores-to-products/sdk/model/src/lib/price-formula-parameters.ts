export interface IPriceFormulaParameter {
  name: string;
  label: string;
  unit: string;
  source: string;
  description: string;
  appliesTo: "checkout" | "work" | "both";
}

export interface IStorePriceFormulaAttribute {
  owner: { type: string; id: string };
  key: string;
  field: string;
  number: string | null;
  currencyId?: string;
  currencyIds?: readonly string[];
}

export interface IStorePriceFormulaParameter extends IPriceFormulaParameter {
  value: string;
  currencyId?: string;
}

export interface IPriceFormulaEditorParameter extends IPriceFormulaParameter {
  value?: string;
}

export interface IPriceFormulaCurrency {
  id: string;
  title?: string | null;
  slug?: string | null;
}

type TLocalizedText = readonly [english: string, russian: string];

const units = {
  currency: ["Checkout currency", "Валюта расчёта"],
  items: ["Items", "Штуки"],
  distance: ["km", "км"],
  dimensions: ["cm", "см"],
  weight: ["kg", "кг"],
  volume: ["cm³", "см³"],
  usd: ["USD", "Доллары США"],
  tokens: ["Token", "Токены"],
  percent: ["%", "%"],
} as const satisfies Record<string, TLocalizedText>;

const sources = {
  offer: ["Store offer → Price", "Предложение магазина → Цена"],
  cart: ["Cart", "Корзина"],
  service: ["Selected service", "Выбранная услуга"],
  route: ["Delivery route", "Маршрут доставки"],
  packages: ["Main offer → Packages", "Основное предложение → Упаковки"],
  provider: ["Agent run → Provider usage", "Запуск агента → Данные провайдера"],
  topup: ["Reference wallet top-up", "Эталонное пополнение кошелька"],
  store: [
    "Pricing formula → This store’s rates",
    "Тариф → Ставки этого магазина",
  ],
} as const satisfies Record<string, TLocalizedText>;

interface IParameterDefinition {
  label: TLocalizedText;
  unit: keyof typeof units;
  source: keyof typeof sources;
  description: TLocalizedText;
  appliesTo: IPriceFormulaParameter["appliesTo"];
}

const parameters = {
  unit_price: {
    label: ["Price per item", "Цена за единицу"],
    unit: "currency",
    source: "offer",
    description: [
      "The offer’s price per item in the checkout currency. Usage pricing requires a price of 0 Token.",
      "Цена за единицу в выбранной валюте. Для оплаты по расходу агента укажите цену 0 токенов.",
    ],
    appliesTo: "both",
  },
  quantity: {
    label: ["Order quantity", "Количество товара"],
    unit: "items",
    source: "cart",
    description: [
      "The number of units of the main product in the cart. Usage pricing uses 1.",
      "Количество единиц основного товара в корзине. Для оплаты по расходу агента используется 1.",
    ],
    appliesTo: "both",
  },
  serviced_qty: {
    label: ["Quantity selected for service", "Количество единиц для услуги"],
    unit: "items",
    source: "service",
    description: [
      "The number of units of the main product covered by the selected service.",
      "Число единиц основного товара, на которые покупатель выбрал услугу.",
    ],
    appliesTo: "checkout",
  },
  serviced_subtotal: {
    label: [
      "Value of items selected for service",
      "Стоимость единиц для услуги",
    ],
    unit: "currency",
    source: "service",
    description: [
      "The share of the main product charge for the quantity covered by the selected service.",
      "Часть стоимости основного товара, которая приходится на единицы, выбранные для услуги.",
    ],
    appliesTo: "checkout",
  },
  distance_km: {
    label: ["Road distance", "Расстояние по маршруту"],
    unit: "distance",
    source: "route",
    description: [
      "Road distance from the configured origin to the buyer’s delivery address. Available for shipping.",
      "Расстояние по маршруту от указанной точки отправления до адреса покупателя. Используется для доставки.",
    ],
    appliesTo: "checkout",
  },
  length_cm: {
    label: ["Package length", "Длина упаковки"],
    unit: "dimensions",
    source: "packages",
    description: [
      "Outside length when the main offer has a single package type.",
      "Внешняя длина упаковки, если в основном предложении указан один тип упаковки.",
    ],
    appliesTo: "checkout",
  },
  width_cm: {
    label: ["Package width", "Ширина упаковки"],
    unit: "dimensions",
    source: "packages",
    description: [
      "Outside width when the main offer has a single package type.",
      "Внешняя ширина упаковки, если в основном предложении указан один тип упаковки.",
    ],
    appliesTo: "checkout",
  },
  height_cm: {
    label: ["Package height", "Высота упаковки"],
    unit: "dimensions",
    source: "packages",
    description: [
      "Outside height when the main offer has a single package type.",
      "Внешняя высота упаковки, если в основном предложении указан один тип упаковки.",
    ],
    appliesTo: "checkout",
  },
  weight_kg: {
    label: ["Package gross weight", "Вес с упаковкой"],
    unit: "weight",
    source: "packages",
    description: [
      "Gross weight of one package when the main offer has a single package type.",
      "Вес одной упаковки с содержимым, если в основном предложении указан один тип упаковки.",
    ],
    appliesTo: "checkout",
  },
  total_weight_kg: {
    label: ["Total gross weight", "Общий вес с упаковкой"],
    unit: "weight",
    source: "packages",
    description: [
      "Total gross weight across all packages and ordered units of the main product.",
      "Вес всех упаковок с содержимым для заказанного количества основного товара.",
    ],
    appliesTo: "checkout",
  },
  total_volume_cm3: {
    label: ["Total package volume", "Общий объём упаковок"],
    unit: "volume",
    source: "packages",
    description: [
      "Sum of the outside volumes of all packages for the ordered quantity of the main product.",
      "Сумма объёмов по внешним габаритам всех упаковок для заказанного количества основного товара.",
    ],
    appliesTo: "checkout",
  },
  provider_usd: {
    label: ["Provider cost", "Затраты на провайдера"],
    unit: "usd",
    source: "provider",
    description: [
      "Actual provider cost for the agent run, based on measured model usage.",
      "Фактические затраты на провайдера за запуск агента по данным об использовании модели.",
    ],
    appliesTo: "work",
  },
  topup_tokens: {
    label: ["Tokens in the reference top-up", "Токены в эталонном пополнении"],
    unit: "tokens",
    source: "topup",
    description: [
      "The number of tokens credited by the reference top-up. Dividing by topup_usd gives tokens per dollar.",
      "Количество токенов, которое зачисляется при эталонном пополнении. Разделите на topup_usd, чтобы получить число токенов за доллар.",
    ],
    appliesTo: "work",
  },
  topup_usd: {
    label: ["Reference top-up price", "Цена эталонного пополнения"],
    unit: "usd",
    source: "topup",
    description: [
      "The price of the reference top-up in US dollars.",
      "Цена эталонного пополнения кошелька в долларах США.",
    ],
    appliesTo: "work",
  },
} as const satisfies Record<string, IParameterDefinition>;

const indexedParameters = {
  length_cm: {
    label: ["Length of package {index}", "Длина упаковки № {index}"],
    unit: "dimensions",
    description: [
      "Outside length of this package type.",
      "Внешняя длина упаковки этого типа.",
    ],
  },
  width_cm: {
    label: ["Width of package {index}", "Ширина упаковки № {index}"],
    unit: "dimensions",
    description: [
      "Outside width of this package type.",
      "Внешняя ширина упаковки этого типа.",
    ],
  },
  height_cm: {
    label: ["Height of package {index}", "Высота упаковки № {index}"],
    unit: "dimensions",
    description: [
      "Outside height of this package type.",
      "Внешняя высота упаковки этого типа.",
    ],
  },
  weight_kg: {
    label: [
      "Gross weight of package {index}",
      "Вес упаковки № {index} с содержимым",
    ],
    unit: "weight",
    description: [
      "Gross weight of one package of this type.",
      "Вес одной упаковки этого типа с содержимым.",
    ],
  },
  count: {
    label: ["Count of package type {index}", "Число упаковок типа № {index}"],
    unit: "items",
    description: [
      "Number of packages of this type per unit of the main product.",
      "Количество упаковок этого типа на единицу основного товара.",
    ],
  },
} as const satisfies Record<
  string,
  Pick<IParameterDefinition, "label" | "unit" | "description">
>;

const packageIndexDescription: TLocalizedText = [
  "The number is the position of the package type in the offer, starting from 1.",
  "Номер означает позицию типа упаковки в предложении. Нумерация начинается с 1.",
];

export const priceFormulaIdentifierPattern = /^[a-z][a-z0-9_]*$/;

const indexedParameterPattern = new RegExp(
  `^package_([1-9][0-9]*)_(${Object.keys(indexedParameters).join("|")})$`,
);

function fixedParameter(
  name: string,
  definition: IParameterDefinition,
  locale: 0 | 1,
): IPriceFormulaParameter {
  return {
    name,
    label: definition.label[locale],
    unit: units[definition.unit][locale],
    source: sources[definition.source][locale],
    description: definition.description[locale],
    appliesTo: definition.appliesTo,
  };
}

function indexedParameter(
  index: string,
  suffix: keyof typeof indexedParameters,
  locale: 0 | 1,
): IPriceFormulaParameter {
  const definition = indexedParameters[suffix];
  return {
    name: `package_${index}_${suffix}`,
    label: definition.label[locale].replace("{index}", index),
    unit: units[definition.unit][locale],
    source: sources.packages[locale],
    description: `${definition.description[locale]} ${packageIndexDescription[locale]}`,
    appliesTo: "checkout",
  };
}

export function isPriceFormulaRuntimeInput(name: string): boolean {
  return Object.hasOwn(parameters, name) || indexedParameterPattern.test(name);
}

export function isCurrencylessPriceFormulaCoefficient(name: string): boolean {
  return name.endsWith("_percent");
}

export function getPriceFormulaParameters(
  language: string,
): IPriceFormulaParameter[] {
  const locale = language === "ru" ? 1 : 0;
  const fixed = Object.entries(parameters).map(([name, definition]) =>
    fixedParameter(name, definition, locale),
  );
  const indexed = Object.keys(indexedParameters).map((suffix) =>
    indexedParameter("1", suffix as keyof typeof indexedParameters, locale),
  );
  return [...fixed, ...indexed];
}

export function getPriceFormulaParameter(
  name: string,
  language: string,
): IPriceFormulaParameter | undefined {
  const locale = language === "ru" ? 1 : 0;
  if (Object.hasOwn(parameters, name)) {
    return fixedParameter(
      name,
      parameters[name as keyof typeof parameters],
      locale,
    );
  }
  const match = indexedParameterPattern.exec(name);
  if (match) {
    return indexedParameter(
      match[1],
      match[2] as keyof typeof indexedParameters,
      locale,
    );
  }
  return undefined;
}

export function getStorePriceFormulaParameter(
  name: string,
  language: string,
): IPriceFormulaParameter | undefined {
  if (
    !priceFormulaIdentifierPattern.test(name) ||
    isPriceFormulaRuntimeInput(name)
  ) {
    return undefined;
  }
  const locale = language === "ru" ? 1 : 0;
  const percent = isCurrencylessPriceFormulaCoefficient(name);
  const label =
    name === "work_markup_percent"
      ? [
          "Work cost multiplier as a percentage",
          "Множитель стоимости работы в процентах",
        ][locale]
      : name;
  return {
    name,
    label,
    unit: units[percent ? "percent" : "currency"][locale],
    source: sources.store[locale],
    description: percent
      ? [
          "Set this percentage in the store’s rates without a currency. Divide it by 100 to use it as a factor.",
          "Задайте процентную ставку магазина без валюты. Разделите её на 100, чтобы получить множитель.",
        ][locale]
      : [
          "Set the numeric rate under this key in the store’s rates for the checkout currency.",
          "Задайте числовую ставку с этим ключом в тарифе магазина для валюты расчёта.",
        ][locale],
    appliesTo: "both",
  };
}

export function getStorePriceFormulaParameters(
  attributes: readonly IStorePriceFormulaAttribute[],
  storeId: string | undefined,
  language: string,
): IStorePriceFormulaParameter[] {
  const attributesByKey = new Map<
    string,
    Map<string | undefined, IStorePriceFormulaAttribute | null>
  >();
  for (const attribute of attributes) {
    const { owner, key } = attribute;
    if (owner.type !== "store" || owner.id !== storeId) {
      continue;
    }
    const currencyIds =
      attribute.currencyIds ??
      (attribute.currencyId ? [attribute.currencyId] : []);
    const [currencyId] = currencyIds;
    if (
      currencyIds.length > 1 ||
      (!currencyId && !isCurrencylessPriceFormulaCoefficient(key))
    ) {
      continue;
    }
    const matches =
      attributesByKey.get(key) ??
      new Map<string | undefined, IStorePriceFormulaAttribute | null>();
    matches.set(currencyId, matches.has(currencyId) ? null : attribute);
    attributesByKey.set(key, matches);
  }

  const result: IStorePriceFormulaParameter[] = [];
  for (const [key, matches] of attributesByKey) {
    const parameter = getStorePriceFormulaParameter(key, language);
    if (!parameter) {
      continue;
    }
    for (const [currencyId, attribute] of matches) {
      if (
        !attribute ||
        attribute.field !== "number" ||
        attribute.number === null ||
        attribute.number.length > 100 ||
        !/^\d+(?:\.\d+)?$/.test(attribute.number)
      ) {
        continue;
      }
      result.push({ ...parameter, value: attribute.number, currencyId });
    }
  }
  return result;
}

export function getPriceFormulaEditorParameters(
  language: string,
  attributes: readonly IStorePriceFormulaAttribute[] = [],
  storeId?: string,
  currencies: readonly IPriceFormulaCurrency[] = [],
): IPriceFormulaEditorParameter[] {
  const storeParameters = new Map<string, IPriceFormulaEditorParameter>();
  const currencyNames = new Map(
    currencies.map(({ id, title, slug }) => [id, title || slug]),
  );
  for (const {
    value,
    currencyId,
    ...parameter
  } of getStorePriceFormulaParameters(attributes, storeId, language)) {
    const currency = currencyId ? currencyNames.get(currencyId) : undefined;
    const numericValue = isCurrencylessPriceFormulaCoefficient(parameter.name)
      ? `${value}%`
      : value;
    const displayedValue = currency
      ? `${numericValue} ${currency}`
      : numericValue;
    const existingValue = storeParameters.get(parameter.name)?.value;
    storeParameters.set(parameter.name, {
      ...parameter,
      value: existingValue
        ? `${existingValue}, ${displayedValue}`
        : displayedValue,
    });
  }
  const workMultiplier = getStorePriceFormulaParameter(
    "work_markup_percent",
    language,
  );
  if (workMultiplier && !storeParameters.has(workMultiplier.name)) {
    storeParameters.set(workMultiplier.name, workMultiplier);
  }
  return [...getPriceFormulaParameters(language), ...storeParameters.values()];
}
