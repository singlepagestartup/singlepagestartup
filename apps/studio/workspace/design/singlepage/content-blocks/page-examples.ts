import type {
  BlockOf,
  BlockPage,
  PageBlock,
} from "../../../utils/products/blocks";

type Kind = PageBlock["type"];

export const names: Record<Kind, string> = {
  navigation: "Навигация по странице",
  hero: "Первый экран",
  steps: "Этапы",
  faq: "Вопросы и ответы",
  contact: "Контакты и действие",
  heading: "Заголовок страницы",
  metrics: "Ключевые показатели",
  chart: "Сравнение значений",
  timeline: "Лента событий",
  records: "Список с фильтрами",
};

export const samples: { [K in Kind]: BlockOf<K> } = {
  navigation: { type: "navigation", title: "Бюро «Форма»" },
  hero: {
    type: "hero",
    title: "Первая встреча с дизайнером",
    description:
      "Покажите свой сайт и расскажите, где теряете клиентов. За час разберём одну страницу и наметим три правки.",
    image:
      "/workspace-assets/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png",
    alt: "Два человека обсуждают проект за столом",
    action: "Запросить встречу",
    href: "mailto:hello@example.org?subject=Встреча",
  },
  steps: {
    type: "steps",
    title: "Как проходит встреча",
    items: [
      {
        title: "Знакомимся",
        description: "Уточняем, с какой задачей человек приходит на сайт.",
      },
      {
        title: "Проходим его путь",
        description:
          "Находим места, где трудно выбрать товар или оставить заявку.",
      },
      {
        title: "Выбираем правки",
        description: "Записываем, что изменить и как проверить результат.",
      },
    ],
  },
  faq: {
    type: "faq",
    title: "Частые вопросы",
    items: [
      {
        title: "Что подготовить?",
        description:
          "Пришлите ссылку на сайт и один вопрос, который часто задают клиенты.",
      },
      {
        title: "Можно прийти с макетом?",
        description:
          "Да. Откройте доступ на просмотр и пришлите ссылку до встречи.",
      },
    ],
  },
  contact: {
    type: "contact",
    title: "Контакты",
    description: "Напишите нам о своём проекте.",
    action: "hello@example.org",
    href: "mailto:hello@example.org",
  },
  heading: {
    type: "heading",
    title: "Обзор проектов",
    description: "Бюро «Форма» · 1–30 июня",
  },
  metrics: {
    type: "metrics",
    title: "Итоги месяца",
    items: [
      { title: "Новые заявки", value: "48", note: "На 6 больше, чем в мае" },
      { title: "Встречи", value: "32", note: "Каждая третья онлайн" },
      { title: "Новые проекты", value: "12", note: "В работе ещё 4 проекта" },
    ],
  },
  chart: {
    type: "chart",
    title: "Источники обращений",
    unit: "число заявок",
    items: [
      { label: "Рекомендации", value: 21 },
      { label: "Сайт", value: 16 },
      { label: "Соцсети", value: 8 },
      { label: "Выставки", value: 3 },
    ],
  },
  timeline: {
    type: "timeline",
    title: "Последние события",
    items: [
      {
        date: "30 июня, 14:30",
        title: "Согласовали макет",
        description: "Кофейня «Север» · Меню для летней веранды",
      },
      {
        date: "29 июня, 10:00",
        title: "Провели первую встречу",
        description: "Мастерская «Глина» · Интернет-магазин",
      },
      {
        date: "27 июня, 16:20",
        title: "Передали файлы в печать",
        description: "Издательство «Лист» · Каталог книг",
      },
    ],
  },
  records: {
    type: "records",
    title: "Проекты бюро",
    items: [
      {
        title: "Меню кофейни «Север»",
        category: "Печать",
        detail: "30 июня",
        status: "Готово",
        tone: "success",
      },
      {
        title: "Магазин мастерской «Глина»",
        category: "Сайты",
        detail: "29 июня",
        status: "В работе",
        tone: "neutral",
      },
      {
        title: "Каталог издательства «Лист»",
        category: "Печать",
        detail: "27 июня",
        status: "На проверке",
        tone: "review",
      },
      {
        title: "Сайт фотостудии «Луч»",
        category: "Сайты",
        detail: "24 июня",
        status: "Готово",
        tone: "success",
      },
    ],
  },
};

export const templates: Record<string, BlockPage> = {
  Сайт: {
    version: 1,
    blocks: [
      samples.navigation,
      samples.hero,
      samples.steps,
      samples.faq,
      samples.contact,
    ],
  },
  Обзор: {
    version: 1,
    blocks: [samples.heading, samples.metrics, samples.chart, samples.timeline],
  },
  Список: { version: 1, blocks: [samples.records, samples.contact] },
};
