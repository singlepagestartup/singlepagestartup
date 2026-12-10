import type { IFrameworkService } from "./interface";

export const services: IFrameworkService[] = [
  {
    slug: "framework-business-brief",
    title: {
      en: "Business brief",
      ru: "Бриф бизнеса",
    },
    summary: {
      en: "A brief with goals, facts, constraints and open questions",
      ru: "Бриф с целями, фактами, ограничениями и открытыми вопросами",
    },
    description: {
      en: "The account manager prepares a brief from your business notes and price list. Review the draft in the order chat and send the account manager any corrections.",
      ru: "Аккаунт-менеджер подготовит бриф по описанию бизнеса, заметкам и прайсу. Прочитайте черновик в чате заказа и отправьте аккаунт-менеджеру свои замечания.",
    },
    price: {
      en: "Charged in USD at twice the measured provider cost",
      ru: "Оплата в USD по фактическому расходу провайдера с коэффициентом 200%",
    },
  },
  {
    slug: "framework-offer-analysis",
    title: {
      en: "Offer analysis",
      ru: "Описание предложения",
    },
    summary: {
      en: "An offer specification with purchasing terms and unit economics",
      ru: "Карточка предложения с условиями покупки и расчётом экономики",
    },
    description: {
      en: "Business analyst.\n\nPrepare offer contents, prices and known costs. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Бизнес-аналитик.\n\nПодготовьте материалы: состав предложения, цены и известные затраты. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "1 900 ₽",
  },
  {
    slug: "framework-competitor-study",
    title: {
      en: "Competitor study",
      ru: "Исследование конкурентов",
    },
    summary: {
      en: "An attributed comparison of competing offers",
      ru: "Сравнение предложений с источниками и выводами",
    },
    description: {
      en: "Market researcher.\n\nPrepare audience, region and links to comparable offers. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Исследователь рынка.\n\nПодготовьте материалы: аудитория, регион и ссылки на сопоставимые предложения. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "2 900 ₽",
  },
  {
    slug: "framework-search-demand",
    title: {
      en: "Search demand",
      ru: "Поисковый спрос",
    },
    summary: {
      en: "Keyword clusters with target pages and priorities",
      ru: "Группы запросов с целевыми страницами и приоритетом",
    },
    description: {
      en: "Search analyst.\n\nPrepare offer, region and a keyword report. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Исследователь спроса.\n\nПодготовьте материалы: предложение, регион и выгрузка запросов. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "2 900 ₽",
  },
  {
    slug: "framework-promotion-strategy",
    title: {
      en: "Promotion strategy",
      ru: "Стратегия продвижения",
    },
    summary: {
      en: "A one-month promotion plan with a priority channel and success measures",
      ru: "План продвижения на месяц с приоритетным каналом и критериями результата",
    },
    description: {
      en: "Marketing strategist.\n\nPrepare business brief, audience, budget and constraints. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Маркетинговый стратег.\n\nПодготовьте материалы: бриф бизнеса, аудитория, бюджет и ограничения. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "4 900 ₽",
  },
  {
    slug: "framework-brand-voice",
    title: {
      en: "Brand and messaging",
      ru: "Бренд и коммуникация",
    },
    summary: {
      en: "Messaging hierarchy, brand voice and examples",
      ru: "Иерархия сообщений, голос бренда и примеры",
    },
    description: {
      en: "Communications strategist.\n\nPrepare strategy and substantiated customer promises. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Стратег по коммуникации.\n\nПодготовьте материалы: стратегия и подтверждённые обещания покупателям. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "3 900 ₽",
  },
  {
    slug: "framework-visual-identity",
    title: {
      en: "Visual direction",
      ru: "Визуальное направление",
    },
    summary: {
      en: "A visual direction board with a concrete application",
      ru: "Лист визуального направления с примером применения",
    },
    description: {
      en: "Brand designer.\n\nPrepare brief, brand guidelines and cleared references. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Бренд-дизайнер.\n\nПодготовьте материалы: бриф, бренд и разрешённые референсы. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "3 900 ₽",
  },
  {
    slug: "framework-campaign-creative",
    title: {
      en: "Campaign creative",
      ru: "Рекламный креатив",
    },
    summary: {
      en: "A finished image for the selected advertising channel",
      ru: "Готовое изображение для выбранного рекламного канала",
    },
    description: {
      en: "Campaign designer.\n\nPrepare offer, audience, format and channel requirements. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Дизайнер рекламы.\n\nПодготовьте материалы: предложение, аудитория, формат и требования канала. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    price: "2 900 ₽",
  },
];
