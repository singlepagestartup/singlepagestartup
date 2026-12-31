import type { IPublication } from "../subject-me-blog-module-publication-editor";

export interface IArticle extends IPublication {
  id: string;
  date: string;
}

export const author = { ru: "Мария Волкова", en: "Maria Volkova" };

export const articles: IArticle[] = [
  {
    id: "calendar",
    date: "2025-12-11",
    access: "public",
    published: true,
    draft: {
      ru: {
        title: "Редакционный календарь",
        summary: "Как мы готовим еженедельные выпуски.",
        body: "<p>В понедельник собираем идеи, а к пятнице готовим письмо читателям.</p>",
      },
      en: {
        title: "Editorial calendar",
        summary: "How we prepare each issue.",
        body: "<p>We collect ideas on Monday and prepare the newsletter by Friday.</p>",
      },
    },
  },
  {
    id: "design",
    date: "2025-12-10",
    access: "paid",
    selected: [{ id: "design-practice", label: "Практика дизайна · Подписка" }],
    sections: [
      {
        id: "review",
        kind: "text",
        title: "Проверка перед выпуском",
        summary: "",
        body: "<p>Пройдите сценарий с клавиатуры и проверьте его на телефоне.</p>",
        items: [],
      },
    ],
    published: true,
    draft: {
      ru: {
        title: "Дизайн-система в работе",
        summary: "Как команда использует общие компоненты каждый день.",
        body: "<p>Вместе с дизайнерами провели ревизию всех карточек в личном кабинете.</p>",
      },
      en: {
        title: "A design system in use",
        summary: "How our team uses shared components.",
        body: "<p>We reviewed every account card with the design team.</p>",
      },
    },
  },
  {
    id: "notes",
    date: "2025-12-08",
    access: "private",
    published: false,
    draft: {
      ru: {
        title: "Заметки к следующему выпуску",
        summary: "Вопросы для интервью.",
        body: "<p>Как собирали первую библиотеку материалов?</p>",
      },
      en: {
        title: "Notes for the next issue",
        summary: "Interview questions.",
        body: "<p>How did you build your first library?</p>",
      },
    },
  },
];

export const longArticle: IArticle = {
  id: "design-review",
  date: "2025-12-07",
  access: "public",
  published: true,
  draft: {
    ru: {
      title:
        "Практическое руководство по подготовке макетов к обсуждению с командой разработки",
      summary: "",
      body: "",
    },
    en: {
      title:
        "A practical guide to preparing your designs for review with the development team",
      summary: "",
      body: "",
    },
  },
};
