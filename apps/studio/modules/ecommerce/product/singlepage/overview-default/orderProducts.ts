import { formatCartMoney } from "../../../cart/shared";
import type { ProductOverviewDefaultProps } from "./interface";

const photos =
  "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-";

// The order keeps its own amounts. These are the current catalogue offers in Studio.
export const orderProducts = {
  planner: {
    slug: "daily-planner",
    title: { en: "Daily planner", ru: "Ежедневник для планирования" },
    description: {
      en: "An undated planner with space for your schedule, priorities and notes.",
      ru: "Недатированный ежедневник с местом для расписания, главных задач и заметок.",
    },
    image: photos + "project-start-v1-square.png",
    amount: 890,
  },
  strategy: {
    slug: "marketing-strategy",
    title: { en: "Marketing strategy", ru: "Маркетинговая стратегия" },
    description: {
      en: "A plan for reaching your audience, with channels, budget and goals.",
      ru: "План продвижения с выбором каналов, бюджетом и целями.",
    },
    image: photos + "business-conversation-square.png",
    amount: 4900,
  },
  review: {
    slug: "campaign-review",
    title: { en: "Campaign review", ru: "Разбор кампании" },
    description: {
      en: "A review of one campaign with recommendations for the next launch.",
      ru: "Разбор одной рекламной кампании с рекомендациями для следующего запуска.",
    },
    image: photos + "project-progress-v1-square.png",
    amount: 1500,
  },
  studio: {
    slug: "studio-subscription",
    title: { en: "Studio subscription", ru: "Подписка на Studio" },
    description: {
      en: "One month of access to Studio.",
      ru: "Доступ к Studio на один месяц.",
    },
    image:
      "/module-assets/images/singlepage/generated/living-focus/blog/subscription-access-square.png",
    amount: 1500,
  },
};

export function orderProductHref(slug: string, language: "en" | "ru") {
  return (
    "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-product-slug--default&args=productSlug:" +
    encodeURIComponent(slug) +
    ";language:" +
    language
  );
}

export function orderProductOverview(
  slug: string | undefined,
  language: "en" | "ru",
): ProductOverviewDefaultProps | undefined {
  const match = Object.entries(orderProducts).find(
    ([, product]) => product.slug === slug,
  );
  if (!match) return;
  const [id, item] = match;
  const title = item.title[language];
  const ru = language === "ru";
  return {
    product: {
      id,
      language,
      slug: item.slug,
      href: orderProductHref(item.slug, language),
      title,
      image: item.image,
      category:
        id === "planner"
          ? ru
            ? "Канцелярия"
            : "Stationery"
          : ru
            ? "Услуги"
            : "Services",
      subtitle: "",
      shortDescription: item.description[language],
      techStack: [],
      prices: [{ id: "rub", code: "RUB", symbol: "₽", amount: item.amount }],
      priceLabel: formatCartMoney(item.amount, "RUB"),
      paymentMethods: [
        {
          id: "card",
          label: ru ? "Банковская карта" : "Bank card",
          description: ru ? "Оплата в рублях" : "Pay in RUB",
          icon: "credit-card",
        },
      ],
      quantityLabel: ru ? "Количество" : "Quantity",
      maxQuantity: id === "studio" ? 1 : undefined,
    },
    gallery: [
      {
        id: id + "-cover",
        placementId: id + "-image",
        src: item.image,
        alt: title,
      },
    ],
    widgets: [],
  };
}
