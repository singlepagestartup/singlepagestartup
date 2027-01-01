import type { IPublication } from "../subject-me-blog-module-publication-editor";
import { exampleArticle } from "../subject-me-blog-module-publication-editor/fixture";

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
      },
      en: {
        title: "Editorial calendar",
        summary: "How we prepare each issue.",
      },
    },
    sections: [
      {
        id: "schedule",
        kind: "text",
        body: {
          ru: "<p>В понедельник собираем идеи, а к пятнице готовим письмо читателям.</p>",
          en: "<p>We collect ideas on Monday and prepare the newsletter by Friday.</p>",
        },
      },
    ],
  },
  { ...exampleArticle, date: "2025-12-10" },
  {
    id: "notes",
    date: "2025-12-08",
    access: "private",
    published: false,
    draft: {
      ru: {
        title: "Заметки к следующему выпуску",
        summary: "Вопросы для интервью.",
      },
      en: {
        title: "Notes for the next issue",
        summary: "Interview questions.",
      },
    },
    sections: [
      {
        id: "interview",
        placementId: "notes-interview-placement",
        kind: "text",
        protected: true,
        body: {
          ru: "<p>Как собирали первую библиотеку материалов?</p>",
          en: "<p>How did you build your first library?</p>",
        },
      },
    ],
  },
  {
    id: "design-review",
    date: "2025-12-07",
    access: "public",
    published: true,
    draft: {
      ru: {
        title:
          "Практическое руководство по подготовке макетов к обсуждению с командой разработки",
        summary: "Что взять с собой на первую встречу.",
      },
      en: {
        title:
          "A practical guide to preparing your designs for review with the development team",
        summary: "What to bring to the first review.",
      },
    },
    sections: [
      {
        id: "checklist",
        kind: "text",
        body: {
          ru: "<p>Подготовьте примеры с реальными данными для каждого состояния.</p>",
          en: "<p>Prepare examples with realistic data for each state.</p>",
        },
      },
    ],
  },
];
