export const publicationSiteName = "SinglePageStartup";
const labels = {
  previewAudience: ["Аудитория предпросмотра", "Preview audience"],
  withAccess: ["С доступом", "With access"],
  guest: ["Гость", "Guest"],
  articleControls: ["Управление статьёй", "Article controls"],
  settings: ["Настройки статьи", "Article settings"],
  slug: ["Адрес статьи", "Article URL"],
  slugPlaceholder: ["Создать автоматически", "Generate automatically"],
  cover: ["Обложка", "Cover"],
  chooseCover: ["Выбрать обложку", "Choose cover"],
  removeCover: ["Убрать обложку", "Remove cover"],
  seoTitle: ["Заголовок для поиска", "Search title"],
  seoDescription: ["Метаописание", "Meta description"],
  linkPreview: ["Превью", "Preview"],
  coverHint: [
    "Обложка видна всем. Рекомендуем 1280 × 720 px, до {size} МБ.",
    "The cover is public. Use 1280 × 720 px, up to {size} MB.",
  ],
  coverSmall: [
    "Для крупного превью лучше выбрать обложку 1280 × 720 px.",
    "Use a 1280 × 720 px cover for a large preview.",
  ],
  coverChecking: ["Проверяем обложку…", "Checking cover…"],
  coverInvalid: [
    "Не удалось открыть изображение. Выберите другой файл.",
    "Could not open this image. Choose a different file.",
  ],
  coverDimensions: [
    "Выберите изображение до {pixels} Мп. Длина каждой стороны до {side} px.",
    "Choose an image up to {pixels} MP and no more than {side} px on either side.",
  ],
  coverFileSize: [
    "Выберите обложку до {size} МБ.",
    "Choose a cover up to {size} MB.",
  ],
  publicationStatus: ["Статус статьи", "Publication status"],
  draft: ["Черновик", "Draft"],
  published: ["Опубликована", "Published"],
  saveDraft: ["Сохранить черновик", "Save draft"],
  access: ["Доступ к статье", "Article access"],
  lockBlock: ["Закрыть блок", "Restrict block"],
  openBlock: ["Открыть блок для всех", "Make block public"],
  public: ["Открытая статья", "Public article"],
  private: ["Закрытые блоки", "Private blocks"],
  paid: ["Платные блоки", "Paid blocks"],
  publicHelp: ["Все блоки видны читателям.", "Readers can see every block."],
  privateHelp: [
    "Блоки с замком видите только вы.",
    "Only you can see blocks marked with a lock.",
  ],
  paidHelp: [
    "Покупка любого выбранного товара открывает все блоки с замком.",
    "Any selected product unlocks all blocks marked with a lock.",
  ],
  publicBody: ["Текст статьи", "Article body"],
  removeBlock: ["Удалить раздел", "Remove section"],
  removeBlockQuestion: ["Удалить раздел {number}?", "Remove section {number}?"],
  removeBlockWarning: [
    "Раздел будет удалён из всех языковых версий статьи.",
    "This will remove the section from every language version of the article.",
  ],
  restoreBlock: ["Вернуть раздел", "Restore section"],
  removedBlock: [
    "Раздел {number} будет удалён при сохранении.",
    "Section {number} will be removed when you save.",
  ],
  cancel: ["Отмена", "Cancel"],
  existingProtected: [
    "У статьи есть отдельные закрытые вложения. Они должны остаться под защитой.",
    "This article has separate private attachments and must keep restricted access.",
  ],
  pendingProtected: [
    "Снимите замки с блоков, чтобы открыть статью.",
    "Unlock all blocks to make the article public.",
  ],
  addBlock: ["Добавить раздел", "Add section"],
  headingLanguage: ["Язык заголовка и описания", "Title and summary language"],
  blockLanguage: ["Язык блока {number}", "Block language {number}"],
  seoLanguage: ["Язык SEO", "SEO language"],
  previewLanguage: ["Язык предпросмотра", "Preview language"],
  english: ["Английский", "English"],
  russian: ["Русский", "Russian"],
  save: ["Сохранить изменения", "Save changes"],
  publish: ["Опубликовать статью", "Publish article"],
  saved: ["Изменения сохранены.", "Changes saved."],
  previewArticle: ["Предпросмотр", "Preview"],
  returnToEditor: ["К редактированию", "Back to editing"],
} as const;

export function publicationText(language: string) {
  const index = language === "ru" ? 0 : 1;
  return Object.fromEntries(
    Object.entries(labels).map(([key, text]) => [key, text[index]]),
  ) as { [Key in keyof typeof labels]: string };
}
