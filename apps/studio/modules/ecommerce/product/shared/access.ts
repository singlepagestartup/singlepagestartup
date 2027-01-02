import type { ISearchSelectOption } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
export const accessLabels = {
  linkedProducts: ["Товары для доступа", "Access products"],
  chooseProducts: ["Выбрать товары", "Choose products"],
  searchProducts: ["Поиск по товару или магазину", "Search products or stores"],
  selectedProducts: ["Выбрано", "Selected"],
  oneOff: ["Разовая покупка", "One-time purchase"],
  subscription: ["Подписка", "Subscription"],
  unavailableProducts: [
    "Уберите недоступные товары перед сохранением платного доступа.",
    "Remove unavailable products before saving paid access.",
  ],
} as const;
export function accessText(language: string) {
  const index = language === "ru" ? 0 : 1;
  return Object.fromEntries(
    Object.entries(accessLabels).map(([key, text]) => [key, text[index]]),
  ) as { [Key in keyof typeof accessLabels]: string };
}

export function accessProducts(
  language: "ru" | "en",
  additional: ISearchSelectOption[],
) {
  const en = language === "en";
  const text = accessText(language);
  return [
    {
      id: "design-practice",
      store: "design",
      label: en ? "Design practice" : "Практика дизайна",
      type: text.subscription,
    },
    {
      id: "editing-guide",
      store: "editorial",
      label: en ? "Editing guide" : "Руководство по редактуре",
      type: text.oneOff,
    },
    {
      id: "studio-pass",
      store: "design",
      label: en ? "Studio pass" : "Абонемент студии",
      type: text.subscription,
    },
    ...additional.map((item) => ({
      ...item,
      store: "editorial",
      type: text.oneOff,
    })),
  ];
}
