// Matches the default article Open Graph title and site name.
export const publicationSiteName = "SinglePageStartup";

const labels = {
  previewAudience: ["Аудитория предпросмотра", "Preview audience"],
  withAccess: ["С доступом", "With access"],
  guest: ["Гость", "Guest"],
  articleControls: ["Управление статьёй", "Article controls"],
  settings: ["Настройки статьи", "Article settings"],
  slug: ["Адрес статьи", "Article URL"],
  slugPlaceholder: ["Создать автоматически", "Generate automatically"],
  slugInvalid: [
    "Для адреса используйте латинские буквы и цифры. Слова можно разделить дефисом или подчёркиванием.",
    "Use letters a–z and numbers in the URL. Separate words with a hyphen or underscore.",
  ],
  slugInUse: [
    "Этот адрес уже занят. Выберите другой адрес статьи.",
    "This URL is taken. Choose a different article URL.",
  ],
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
  translationMissing: ["Добавьте перевод", "Add translation"],
  unavailable: [
    "Кабинет автора временно недоступен.",
    "The author workspace is currently unavailable.",
  ],
  signInMessage: [
    "Войдите, чтобы управлять публикациями.",
    "Sign in to manage your publications.",
  ],
  signIn: ["Войти", "Sign in"],
  register: ["Зарегистрироваться", "Register"],
  loading: ["Загружаем публикации…", "Loading publications…"],
  loadError: [
    "Не удалось загрузить публикации.",
    "Could not load publications.",
  ],
  noProfiles: [
    "У вашего аккаунта пока нет социального профиля.",
    "Your account has no social profile yet.",
  ],
  profileSettings: ["Настройки профиля", "Profile settings"],
  profiles: ["Профиль автора", "Author profile"],
  chooseProfile: ["Выберите профиль", "Choose a profile"],
  profileUnavailable: [
    "Этот профиль недоступен.",
    "This profile is unavailable.",
  ],
  articleUnavailable: [
    "Эта статья недоступна.",
    "This article is unavailable.",
  ],
  chooseAnotherProfile: ["Выбрать другой профиль", "Choose another profile"],
  retry: ["Повторить", "Retry"],
  newArticle: ["Новая статья", "New article"],
  deleteArticle: ["Удалить статью", "Delete article"],
  deleteArticleQuestion: ["Удалить статью «{title}»?", "Delete “{title}”?"],
  deleteArticleWarning: [
    "Статья и её закрытые разделы попадут в корзину. Читатели потеряют доступ к файлам через эту публикацию. Материалы в других статьях останутся на месте.",
    "The article and its private sections will move to the trash. Readers will lose access to its files through this publication. Other articles will keep their shared content.",
  ],
  deletingArticle: ["Удаляем…", "Deleting…"],
  deleteArticleError: [
    "Не удалось удалить статью. Повторите попытку.",
    "Could not delete the article. Try again.",
  ],
  deleteArticleConflict: [
    "Не удалось проверить права на материалы статьи. Обратитесь к администратору.",
    "We could not verify access to this article’s content. Contact an administrator.",
  ],
  noArticles: ["Публикаций пока нет.", "No publications yet"],
  myPublications: ["Мои публикации", "My publications"],
  firstArticleHint: [
    "Создайте первую статью и сохраните её как черновик.",
    "Create your first article and save it as a draft.",
  ],
  article: ["Статья", "Article"],
  articleDate: ["Изменена", "Updated"],
  statusColumn: ["Статус", "Status"],
  accessColumn: ["Доступ", "Access"],
  publicationStatus: ["Статус статьи", "Publication status"],
  draft: ["Черновик", "Draft"],
  published: ["Опубликована", "Published"],
  saveDraft: ["Сохранить черновик", "Save draft"],
  draftTitleRequired: ["Введите заголовок черновика.", "Enter a draft title."],
  access: ["Доступ к статье", "Article access"],
  lockBlock: ["Закрыть блок", "Restrict block"],
  openBlock: ["Открыть блок для всех", "Make block public"],
  privateBlock: ["Только для автора", "Author only"],
  paidBlock: ["По покупке", "Requires purchase"],
  photoPosition: ["Фотография {number}", "Photograph {number}"],
  addPhoto: ["Добавить фото", "Add photos"],
  replaceFile: ["Заменить файл", "Replace file"],
  deleteFile: ["Удалить файл", "Delete file"],
  photoDescription: ["Описание фото", "Photo description"],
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
  publicSection: ["Открытая часть", "Public section"],
  teaser: ["Вступление для всех читателей", "Public introduction"],
  publicBody: ["Текст статьи", "Article body"],
  bodyPrompt: [
    "Фото, видео и другие блоки по /",
    "Press / for photos, videos and other blocks",
  ],
  mediaCount: [
    "В открытой части статьи можно добавить до {count} файлов, включая фото и видео.",
    "Add up to {count} files in public blocks, including photos and videos.",
  ],
  mediaLimit: [
    "За один раз можно загрузить до {size} МБ файлов, из них до {photos} МБ фотографий и вложений.",
    "Upload up to {size} MB at a time, including up to {photos} MB of photos and downloads.",
  ],
  mediaMissing: [
    "Файл недоступен. Удалите блок и добавьте файл заново.",
    "The file is missing. Remove the block and insert the file again.",
  ],
  title: ["Заголовок", "Title"],
  summary: ["Краткое описание", "Summary"],
  protectedSection: ["Закрытая часть", "Protected section"],
  existingProtected: [
    "У статьи есть отдельные закрытые вложения. Они должны остаться под защитой.",
    "This article has separate private attachments and must keep restricted access.",
  ],
  pendingProtected: [
    "Снимите замки с блоков, чтобы открыть статью.",
    "Unlock all blocks to make the article public.",
  ],
  paidContentRequired: [
    "Закройте хотя бы один блок замком справа.",
    "Use the lock on the right to restrict at least one block.",
  ],
  addBlock: ["Добавить раздел", "Add section"],
  addBlockAfter: [
    "Добавить раздел после раздела {number}",
    "Add section after section {number}",
  ],
  moveBlockUp: ["Поднять раздел", "Move section up"],
  moveBlockDown: ["Опустить раздел", "Move section down"],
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
  blockTitle: ["Заголовок раздела", "Section title"],
  fileTooLarge: [
    "Размер вложения превышает допустимый предел.",
    "The attachment exceeds the upload limit.",
  ],
  headingLanguage: ["Язык заголовка и описания", "Title and summary language"],
  blockLanguage: ["Язык блока {number}", "Block language {number}"],
  seoLanguage: ["Язык SEO", "SEO language"],
  previewLanguage: ["Язык предпросмотра", "Preview language"],
  english: ["Английский", "English"],
  russian: ["Русский", "Russian"],
  save: ["Сохранить изменения", "Save changes"],
  publish: ["Опубликовать статью", "Publish article"],
  saving: ["Сохраняем…", "Saving…"],
  saved: ["Изменения сохранены.", "Changes saved."],
  openArticle: ["Открыть статью", "Open article"],
  saveError: [
    "Не удалось сохранить статью. Проверьте поля и повторите.",
    "Could not save the article. Check the fields and try again.",
  ],
  partialDraftError: [
    "Статья осталась в черновиках. Повторите сохранение, чтобы записать все изменения.",
    "The article is still a draft. Retry to save the remaining changes.",
  ],
  partialError: [
    "Открытая часть сохранена. Повторите сохранение для оставшегося текста или файлов.",
    "The public section was saved. Retry to finish saving the remaining text or files.",
  ],
  uncertainError: [
    "Не удалось подтвердить сохранение. Повторите тот же запрос.",
    "Saving could not be confirmed. Retry the same request.",
  ],
  articleFieldsInvalid: [
    "Заполните заголовок и текст на одном языке. Перевод необязателен.",
    "Enter a title and body in one language. A translation is optional.",
  ],
  protectedFieldsInvalid: [
    "Добавьте текст или материал для закрытого раздела.",
    "Add text or material to the protected section.",
  ],
  blockType: ["Тип блока", "Block type"],
  blockText: ["Текст", "Text"],
  blockPhoto: ["Фото", "Photo"],
  blockVideo: ["Видео", "Video"],
  blockGallery: ["Карусель фото", "Photo carousel"],
  blockFile: ["Файл для скачивания", "Downloadable file"],
  blockDivider: ["Разделитель", "Divider"],
  selectFile: ["Выбрать файл для блока", "Select block file"],
  choosePhoto: [
    "Выберите фото в формате JPG, PNG, WebP или AVIF.",
    "Choose a JPG, PNG, WebP or AVIF photo.",
  ],
  chooseVideo: [
    "Выберите видео в формате MP4 или WebM.",
    "Choose an MP4 or WebM video.",
  ],
  tooManyPhotos: [
    "В один блок можно добавить до {count} фотографий.",
    "You can add up to {count} photos per block.",
  ],
  cancel: ["Отмена", "Cancel"],
  invalidMaterial: [
    "Проверьте поля и вложения этого материала.",
    "Check the fields and attachments in this material.",
  ],
  materialFileUnavailable: [
    "Выберите доступный файл для материала.",
    "Choose an available file for this material.",
  ],
  previewArticle: ["Предпросмотр", "Preview"],
  returnToEditor: ["К редактированию", "Back to editing"],
  missingTranslationField: [
    "Заполните поле или очистите незавершённый перевод.",
    "Fill in this field or clear the unfinished translation.",
  ],
  invalidLink: [
    "Проверьте адрес и название ссылки или вставьте текст без форматирования.",
    "Check the link address and title, or paste as plain text.",
  ],
  invalidTitle: [
    "Используйте до 160 символов без угловых скобок.",
    "Use up to 160 characters without angle brackets.",
  ],
  invalidFormat: [
    "Упростите форматирование или вставьте обычный текст.",
    "Simplify the formatting or paste as plain text.",
  ],
  summaryTooLong: [
    "Сократите описание до 500 символов.",
    "Shorten the summary to 500 characters.",
  ],
  textTooLong: [
    "Сократите текст или уберите лишнее форматирование.",
    "Shorten the text or remove extra formatting.",
  ],
  productRequired: [
    "Выберите хотя бы один товар для платных блоков.",
    "Choose at least one product for the paid blocks.",
  ],
  linkedProducts: ["Товары для доступа", "Access products"],
  chooseProducts: ["Выбрать товары", "Choose products"],
  searchProducts: ["Поиск по товару или магазину", "Search products or stores"],
  selectedProducts: ["Выбрано", "Selected"],
  productLimit: ["Максимум товаров", "Product limit"],
  storeFilter: ["Фильтр по магазину", "Filter by store"],
  allStores: ["Все магазины", "All stores"],
  productLoadError: [
    "Не удалось загрузить товары магазинов.",
    "Could not load store products.",
  ],
  productLoading: ["Загружаем товары…", "Loading products…"],
  oneOff: ["Разовая покупка", "One-time purchase"],
  subscription: ["Подписка", "Subscription"],
  unavailableProduct: ["Недоступный товар", "Unavailable product"],
  unavailableProducts: [
    "Уберите недоступные товары перед сохранением платного доступа.",
    "Remove unavailable products before saving paid access.",
  ],
} as const;

export function publicationText(language: string) {
  const index = language === "ru" ? 0 : 1;
  return Object.fromEntries(
    Object.entries(labels).map(([key, text]) => [key, text[index]]),
  ) as { [Key in keyof typeof labels]: string };
}

export function localizedTitle(
  value: Partial<Record<string, string>>,
  language: string,
) {
  return value[language] || value.en || value.ru || "";
}
