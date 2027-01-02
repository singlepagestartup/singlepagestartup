import type { IPublication } from "./interface";

export const exampleArticle = {
  id: "design",
  slug: "design-system-review",
  access: "paid",
  published: true,
  selected: [{ id: "design-practice", label: "Design practice" }],
  draft: {
    ru: {
      title: "Дизайн-система в работе",
      summary: "Как мы проверяем компоненты перед выпуском.",
    },
    en: {
      title: "A design system in use",
      summary: "How our team reviews components before a release.",
    },
  },
  sections: [
    {
      id: "introduction",
      kind: "text",
      body: {
        ru: "<p>На прошлой неделе мы сравнили карточки заказов, публикаций и счетов. В каждой из них статус был на своём месте. Но стоило открыть две страницы рядом, как оказалось, что мы используем три цвета для одного состояния.</p>",
        en: "<p>Last week we compared the cards we use for orders, publications and accounts. Each looked fine on its own. Side by side, we spotted three different colors for the same status.</p>",
      },
    },
    {
      id: "review",
      placementId: "design-review-placement",
      kind: "text",
      protected: true,
      body: {
        ru: "<h2>Проверка перед выпуском</h2><p>Откройте обе страницы на телефоне. Сверьте статусы, затем пройдите тот же путь с клавиатуры на компьютере.</p>",
        en: "<h2>Pre-release checklist</h2><p>Open both pages on a phone and compare their status labels. Then follow the same steps on a computer using only the keyboard.</p>",
      },
    },
  ],
} satisfies IPublication;
