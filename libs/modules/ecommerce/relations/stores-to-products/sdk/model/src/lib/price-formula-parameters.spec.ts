import {
  getPriceFormulaEditorParameters,
  getPriceFormulaParameter,
  getPriceFormulaParameters,
  getStorePriceFormulaParameter,
  getStorePriceFormulaParameters,
} from "./price-formula-parameters";

it("lists checkout and metered parameters and resolves a concrete package index", () => {
  const parameters = getPriceFormulaParameters("en");
  expect(parameters.map(({ name }) => name)).toEqual([
    "unit_price",
    "quantity",
    "serviced_qty",
    "serviced_subtotal",
    "distance_km",
    "length_cm",
    "width_cm",
    "height_cm",
    "weight_kg",
    "total_weight_kg",
    "total_volume_cm3",
    "provider_usd",
    "package_1_length_cm",
    "package_1_width_cm",
    "package_1_height_cm",
    "package_1_weight_kg",
    "package_1_count",
  ]);
  expect(
    getPriceFormulaParameter("usd_per_million_wallet_tokens", "en"),
  ).toBeUndefined();
  expect(
    getStorePriceFormulaParameter("usd_per_million_wallet_tokens", "ru"),
  ).toBeUndefined();
  expect(getPriceFormulaParameter("package_2_weight_kg", "ru")).toMatchObject({
    name: "package_2_weight_kg",
    label: "Вес упаковки № 2 с содержимым",
    unit: "кг",
    appliesTo: "checkout",
  });
  expect(getPriceFormulaParameter("provider_usd", "ru")).toMatchObject({
    label: "Стоимость работы исполнителя",
    description: expect.stringContaining("USD-счёт исполнителя"),
  });
  expect(getPriceFormulaParameter("package_0_count", "ru")).toBeUndefined();
});

it("describes unscoped store keys without supplying a store value", () => {
  expect(
    getStorePriceFormulaParameter("work_markup_percent", "ru"),
  ).toMatchObject({
    label: "Наценка магазина",
    unit: "%",
    source: "Атрибуты магазина",
    description: expect.stringContaining("1,20 USD"),
  });
  expect(
    getStorePriceFormulaParameter("dispatch_fee", "en"),
  ).not.toHaveProperty("value");
  expect(getStorePriceFormulaParameter("dispatch-fee", "en")).toBeUndefined();
  expect(getStorePriceFormulaParameter("unit_price", "en")).toBeUndefined();
});

it("supplies numeric coefficients for the selected store and their currencies", () => {
  const storeRate = {
    owner: { type: "store", id: "seller" },
    key: "work_markup_percent",
    field: "number",
    number: "20",
  };
  const attributes = [
    storeRate,
    { ...storeRate, owner: { type: "store", id: "other" }, number: "99" },
    { ...storeRate, key: "unit_price", currencyId: "usd" },
    { ...storeRate, key: "dispatch_fee" },
    { ...storeRate, key: "dispatch_fee", number: "20", currencyId: "rub" },
    { ...storeRate, key: "dispatch_fee", number: "0.25", currencyId: "usd" },
  ];

  expect(
    getStorePriceFormulaParameters(attributes, "seller", "en"),
  ).toMatchObject([
    { name: "work_markup_percent", value: "20", unit: "%" },
    { name: "dispatch_fee", value: "20", currencyId: "rub" },
    { name: "dispatch_fee", value: "0.25", currencyId: "usd" },
  ]);
  expect(getStorePriceFormulaParameters(attributes, undefined, "en")).toEqual(
    [],
  );
  const editorParameters = getPriceFormulaEditorParameters(
    "en",
    attributes,
    "seller",
    [
      { id: "rub", title: "RUB" },
      { id: "usd", slug: "USD" },
    ],
  );
  expect(editorParameters.slice(-2)).toMatchObject([
    { name: "work_markup_percent", value: "20%" },
    { name: "dispatch_fee", value: "20 RUB, 0.25 USD" },
  ]);
  expect(getPriceFormulaEditorParameters("en").at(-1)).not.toHaveProperty(
    "value",
  );
});

it("omits ambiguous rates while keeping valid rates for other currencies", () => {
  const storeRate = {
    owner: { type: "store", id: "seller" },
    key: "dispatch_fee",
    field: "number",
    number: "20",
    currencyIds: ["usd"],
  };
  const markup = {
    ...storeRate,
    key: "work_markup_percent",
    number: "20",
    currencyIds: [],
  };
  const attributes = [
    storeRate,
    { ...storeRate, number: null },
    { ...storeRate, number: "50", currencyIds: ["rub"] },
    {
      ...storeRate,
      number: "70",
      currencyId: "rub",
      currencyIds: ["rub", "usd"],
    },
    { ...storeRate, key: "fuel_percent", currencyIds: ["usd", "rub"] },
    markup,
    { ...markup, number: "250" },
  ];

  expect(
    getStorePriceFormulaParameters(attributes, "seller", "en"),
  ).toMatchObject([{ name: "dispatch_fee", value: "50", currencyId: "rub" }]);
  const options = getPriceFormulaEditorParameters("en", attributes, "seller", [
    { id: "rub", title: "RUB" },
    { id: "usd", title: "USD" },
  ]);
  expect(options.find(({ name }) => name === "dispatch_fee")?.value).toBe(
    "50 RUB",
  );
  expect(options.find(({ name }) => name === "fuel_percent")).toBeUndefined();
  expect(
    options.find(({ name }) => name === "work_markup_percent"),
  ).not.toHaveProperty("value");
});

jest.mock("./startup/price-formula-labels.json", () => ({
  fr: {
    "parameter.provider_usd.label": "Coût du fournisseur",
    "package.weight_kg.label": "Poids du colis {index}",
  },
}));

it("uses partial project translations for fixed and indexed formula parameters", () => {
  expect(getPriceFormulaParameter("provider_usd", "fr")?.label).toBe(
    "Coût du fournisseur",
  );
  expect(getPriceFormulaParameter("package_3_weight_kg", "fr-FR")?.label).toBe(
    "Poids du colis 3",
  );
  expect(
    getPriceFormulaParameter("provider_usd", "fr")?.description,
  ).toBeTruthy();
});
