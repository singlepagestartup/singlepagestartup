import { resolveFrameworkLink } from "../framework/navigation";

export function catalogHref(path: string) {
  const destination = resolveFrameworkLink(path);
  return typeof destination === "string" ? destination : destination.href;
}

const media = "/module-assets/images/singlepage/generated/living-focus/blog/";
const categories = {
  design: {
    title: { ru: "Дизайн", en: "Design" },
    image: media + "next-server-client-square.png",
    description: {
      ru: "Лендинги и визуальное оформление проектов на SPS.",
      en: "Landing pages and visual presentation for projects built on SPS.",
    },
  },
  "web-development": {
    title: { ru: "Разработка", en: "Development" },
    image: media + "hono-layered-api-square.png",
    description: {
      ru: "Стартапы и приложения на базе фреймворка SinglePageStartup.",
      en: "Startup projects and applications built on the SinglePageStartup framework.",
    },
  },
  "framework-business": {
    title: { ru: "Бизнес и предложение", en: "Business and offer" },
    image: "",
    description: { ru: "", en: "" },
  },
} as const;

const products = {
  "framework-startup": {
    title: {
      en: "Startup development",
      ru: "Разработка стартапа",
    },
    summary: {
      en: "A startup project built on SPS. Development starts at USD 2000; the final scope is agreed separately.",
      ru: "Стартап на базе SPS. Разработка — от 2000 USD; итоговый состав работ согласуется отдельно.",
    },
    description: {
      en: "A startup project built on SPS. Development starts at USD 2000; the final scope is agreed separately. The framework code is free.",
      ru: "Стартап на базе SPS. Разработка — от 2000 USD; итоговый состав работ согласуется отдельно. Код фреймворка бесплатный.",
    },
    category: "web-development",
  },
  "framework-business-brief": {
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
    category: "framework-business",
  },
  "framework-offer-analysis": {
    title: { en: "Offer analysis", ru: "Описание предложения" },
    summary: {
      en: "An offer specification with purchasing terms and unit economics",
      ru: "Карточка предложения с условиями покупки и расчётом экономики",
    },
    description: {
      en: "Business analyst. Inputs: Offer contents, prices and known costs. Review the draft in the order chat. After payment, you can request changes there.",
      ru: "Бизнес-аналитик. Для работы: Состав предложения, цены и известные затраты. Черновик придёт в чат заказа. После оплаты там же можно запросить правки.",
    },
    category: "framework-business",
  },
  "framework-landing": {
    title: {
      en: "Landing page",
      ru: "Лендинг",
    },
    summary: {
      en: "A landing page built on SPS with AI-assisted development. The service price is USD 100.",
      ru: "Лендинг на SPS с разработкой при помощи нейросети. Стоимость услуги — 100 USD.",
    },
    description: {
      en: "A landing page built on SPS with AI-assisted development. The service price is USD 100. The framework code is free.",
      ru: "Лендинг на SPS с разработкой при помощи нейросети. Стоимость услуги — 100 USD. Код фреймворка бесплатный.",
    },
    category: "design",
  },
  "wallet-rub-deposit": {
    title: {
      en: "Top up your RUB wallet",
      ru: "Пополнение рублёвого кошелька",
    },
    summary: {
      en: "Add rubles and kopecks to your bank wallet by card.",
      ru: "Пополните банковский кошелёк картой на сумму в рублях и копейках.",
    },
    description: {
      en: "Enter the amount in rubles and kopecks and select your bank wallet. After card payment is confirmed, the full amount is added to that wallet.\nTo pay for a business brief in USD, open your wallet and exchange rubles. The bank shows the rate and fee before you confirm.",
      ru: "Укажите сумму в рублях и копейках и выберите банковский кошелёк. После подтверждения оплаты картой вся сумма поступит на этот кошелёк.\nЧтобы оплатить бизнес-бриф в USD, откройте кошелёк и обменяйте рубли. Перед подтверждением банк покажет курс и комиссию.",
    },
    category: null,
  },
} as const;

export function getCatalogProduct(slug: string, language: "ru" | "en") {
  if (!Object.hasOwn(products, slug)) return undefined;
  const data = products[slug as keyof typeof products];
  const group = data.category && categories[data.category];
  const category =
    data.category && group
      ? {
          id: data.category,
          label: group.title[language],
          href: catalogHref("/ecommerce/categories/" + data.category),
        }
      : undefined;
  const ru = language === "ru";
  const metered = data.category === "framework-business";
  const deposit = slug === "wallet-rub-deposit";
  const offer = metered
    ? {
        kind: "metered" as const,
        language,
        store: ru ? "Услуги ИИ-агентов" : "AI agent services",
      }
    : deposit
      ? { kind: "deposit" as const, language, href: catalogHref("/ecommerce") }
      : { kind: "unavailable" as const, language };
  const priceLabel = metered
    ? ru
      ? "Оплата в USD по расходу модели"
      : "Pay in USD based on model usage"
    : deposit
      ? ru
        ? "Пополнение в RUB"
        : "Top up in RUB"
      : ru
        ? "Невозможно рассчитать"
        : "Price unavailable";
  return {
    slug,
    offer,
    priceLabel,
    title: data.title[language],
    summary: data.summary[language],
    description: data.description[language],
    image: group?.image ?? "",
    category,
    href: catalogHref("/ecommerce/products/" + slug),
  };
}
export function getCatalogCategory(slug: string, language: "ru" | "en") {
  if (!Object.hasOwn(categories, slug)) return undefined;
  const data = categories[slug as keyof typeof categories];
  return {
    title: data.title[language],
    description: data.description[language],
    image: data.image,
    products: Object.keys(products)
      .map((key) => getCatalogProduct(key, language))
      .filter(
        (item): item is NonNullable<typeof item> => item?.category?.id === slug,
      ),
  };
}
