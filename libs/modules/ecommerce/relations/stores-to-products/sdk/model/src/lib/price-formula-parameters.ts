import { translate } from "@sps/shared-configuration";
import singlepageLabels from "./singlepage/price-formula-labels.json";
import startupLabels from "./startup/price-formula-labels.json";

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

interface IParameterDefinition {
  unit: string;
  source: string;
  appliesTo: IPriceFormulaParameter["appliesTo"];
}

const parameters = {
  unit_price: {
    unit: "currency",
    source: "offer",
    appliesTo: "both",
  },
  quantity: {
    unit: "items",
    source: "cart",
    appliesTo: "both",
  },
  serviced_qty: {
    unit: "items",
    source: "service",
    appliesTo: "checkout",
  },
  serviced_subtotal: {
    unit: "currency",
    source: "service",
    appliesTo: "checkout",
  },
  distance_km: {
    unit: "distance",
    source: "route",
    appliesTo: "checkout",
  },
  length_cm: {
    unit: "dimensions",
    source: "packages",
    appliesTo: "checkout",
  },
  width_cm: {
    unit: "dimensions",
    source: "packages",
    appliesTo: "checkout",
  },
  height_cm: {
    unit: "dimensions",
    source: "packages",
    appliesTo: "checkout",
  },
  weight_kg: {
    unit: "weight",
    source: "packages",
    appliesTo: "checkout",
  },
  total_weight_kg: {
    unit: "weight",
    source: "packages",
    appliesTo: "checkout",
  },
  total_volume_cm3: {
    unit: "volume",
    source: "packages",
    appliesTo: "checkout",
  },
  provider_usd: {
    unit: "usd",
    source: "provider",
    appliesTo: "work",
  },
} as const satisfies Record<string, IParameterDefinition>;

const indexedParameters = {
  length_cm: {
    unit: "dimensions",
  },
  width_cm: {
    unit: "dimensions",
  },
  height_cm: {
    unit: "dimensions",
  },
  weight_kg: {
    unit: "weight",
  },
  count: {
    unit: "items",
  },
} as const;

function label(language: string, key: string) {
  return translate(singlepageLabels, startupLabels, language, key);
}

export const priceFormulaIdentifierPattern = /^[a-z][a-z0-9_]*$/;

const indexedParameterPattern = new RegExp(
  `^package_([1-9][0-9]*)_(${Object.keys(indexedParameters).join("|")})$`,
);

function fixedParameter(
  name: string,
  definition: IParameterDefinition,
  language: string,
): IPriceFormulaParameter {
  return {
    name,
    label: label(language, `parameter.${name}.label`),
    unit: label(language, `unit.${definition.unit}`),
    source: label(language, `source.${definition.source}`),
    description: label(language, `parameter.${name}.description`),
    appliesTo: definition.appliesTo,
  };
}

function indexedParameter(
  index: string,
  suffix: keyof typeof indexedParameters,
  language: string,
): IPriceFormulaParameter {
  const definition = indexedParameters[suffix];
  return {
    name: `package_${index}_${suffix}`,
    label: label(language, `package.${suffix}.label`).replace("{index}", index),
    unit: label(language, `unit.${definition.unit}`),
    source: label(language, "source.packages"),
    description: `${label(language, `package.${suffix}.description`)} ${label(language, "package.indexDescription")}`,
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
  const fixed = Object.entries(parameters).map(([name, definition]) =>
    fixedParameter(name, definition, language),
  );
  const indexed = Object.keys(indexedParameters).map((suffix) =>
    indexedParameter("1", suffix as keyof typeof indexedParameters, language),
  );
  return [...fixed, ...indexed];
}

export function getPriceFormulaParameter(
  name: string,
  language: string,
): IPriceFormulaParameter | undefined {
  if (Object.hasOwn(parameters, name)) {
    return fixedParameter(
      name,
      parameters[name as keyof typeof parameters],
      language,
    );
  }
  const match = indexedParameterPattern.exec(name);
  if (match) {
    return indexedParameter(
      match[1],
      match[2] as keyof typeof indexedParameters,
      language,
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
    name === "usd_per_million_wallet_tokens" ||
    name === "topup_usd" ||
    name === "topup_tokens" ||
    isPriceFormulaRuntimeInput(name)
  ) {
    return undefined;
  }
  const percent = isCurrencylessPriceFormulaCoefficient(name);
  return {
    name,
    label:
      name === "work_markup_percent"
        ? label(language, "store.work_markup_percent.label")
        : name,
    unit: label(language, percent ? "unit.percent" : "unit.currency"),
    source: label(language, "source.store"),
    description: label(
      language,
      name === "work_markup_percent"
        ? "store.work_markup_percent.description"
        : percent
          ? "store.percentDescription"
          : "store.currencyDescription",
    ),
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
