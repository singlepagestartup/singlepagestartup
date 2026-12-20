import type { IEditorPolicy } from "@sps/shared-frontend-components/singlepage/admin-v2/visual-editor/interface";

export const editor: IEditorPolicy = {
  model: {
    page: {
      ru: "Страница исчезнет на всех языках вместе с её связями.",
      en: "The page and its links will be removed in every language.",
    },
    layout: {
      ru: "Макет исчезнет на всех страницах, где используется.",
      en: "Every page using this layout will lose it.",
    },
    widget: {
      ru: "Контейнер исчезнет из всех размещений. Внешние виджеты сохранятся.",
      en: "The container will disappear everywhere. External widgets will remain.",
    },
  },
  relation: {
    "pages-to-layouts": {
      ru: "Макет отсоединится от страницы. Без макета страница может остаться пустой.",
      en: "This page will lose the layout. Without a layout the page may be empty.",
    },
    "pages-to-widgets": {
      ru: "Контейнер исчезнет с этой страницы и сохранится в других размещениях.",
      en: "The container will disappear from this page and remain in its other placements.",
    },
    "layouts-to-widgets": {
      ru: "Контейнер исчезнет со всех страниц этого макета. Сама запись сохранится.",
      en: "The container will disappear from every page using this layout. Its record will remain.",
    },
    "widgets-to-external-widgets": {
      ru: "Блок исчезнет везде, где показан этот контейнер. Оба виджета сохранятся.",
      en: "Every use of this container will lose the block. Both widgets will remain.",
    },
  },
};
