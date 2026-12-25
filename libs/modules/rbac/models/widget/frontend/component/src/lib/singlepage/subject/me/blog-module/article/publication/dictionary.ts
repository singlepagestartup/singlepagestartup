const labels = {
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
  products: ["Продукты для публикаций", "Publication products"],
  noArticles: [
    "У этого профиля пока нет публикаций.",
    "This profile has no publications yet.",
  ],
  myPublications: ["Мои публикации", "My publications"],
  article: ["Статья", "Article"],
  articleDate: ["Изменена", "Updated"],
  access: ["Доступ к статье", "Article access"],
  public: ["Открытая статья", "Public article"],
  private: ["Закрытое продолжение", "Private continuation"],
  paid: ["Платное продолжение", "Paid continuation"],
  publicHelp: [
    "Читатели видят всю открытую часть.",
    "Readers can read the entire public section.",
  ],
  privateHelp: [
    "Продолжение доступно только владельцу.",
    "Only the owner can read the continuation.",
  ],
  paidHelp: [
    "Для чтения продолжения достаточно доступа к любому из выбранных продуктов.",
    "Access to any selected product unlocks the continuation.",
  ],
  publicSection: ["Открытая часть", "Public section"],
  publicArticleHelp: [
    "Заголовок, краткое описание и текст статьи доступны всем после публикации.",
    "The title, summary and full article are public after publishing.",
  ],
  publicSectionHelp: [
    "Заголовок, краткое описание и введение доступны всем после публикации.",
    "The title, summary and introduction are public after publishing.",
  ],
  publicBody: ["Текст статьи", "Article body"],
  publicIntroduction: ["Введение", "Introduction"],
  bodyPrompt: ["Фото и другие блоки по /", "Press / for photos and blocks"],
  protectedPrompt: ["Закрытые блоки по /", "Press / for private blocks"],
  publicPhotoHint: [
    "Введение и фотографии в нём видны всем. Для закрытых фото используйте раздел ниже.",
    "Everyone can see the introduction and its photos. Add private photos below.",
  ],
  photoInvalid: [
    "Выберите фотографию в формате JPG, PNG или WebP размером до {size} МБ.",
    "Choose a JPG, PNG or WebP photo up to {size} MB.",
  ],
  photoLimit: [
    "В статье можно разместить до {count} фотографий. За один раз можно загрузить до {size} МБ.",
    "Use up to {count} photos per article and upload up to {size} MB at a time.",
  ],
  photoMissing: [
    "Не удалось найти выбранное фото. Удалите его из текста и вставьте заново.",
    "A selected photo is missing. Remove it from the article and insert it again.",
  ],
  title: ["Заголовок", "Title"],
  summary: ["Краткое описание", "Summary"],
  protectedSection: ["Закрытая часть", "Protected section"],
  continuation: ["Продолжение статьи", "Article continuation"],
  protectedHelp: [
    "Этот текст хранится отдельно от открытой части статьи.",
    "This text is stored separately from the public section.",
  ],
  existingProtected: [
    "Статья с сохранённым закрытым текстом или файлами может иметь закрытое или платное продолжение.",
    "Articles with saved protected text or files can have a private or paid continuation.",
  ],
  pendingProtected: [
    "Чтобы открыть статью, очистите введённый закрытый текст и уберите выбранные файлы.",
    "Clear the unsaved protected text and remove the selected files to make the article public.",
  ],
  paidContentRequired: [
    "Добавьте закрытый текст или приватный файл для платного продолжения.",
    "Add protected text or a private file for the paid continuation.",
  ],
  addBlock: ["Добавить раздел", "Add section"],
  removeBlock: ["Удалить раздел", "Remove section"],
  restoreBlock: ["Вернуть раздел", "Restore section"],
  removedBlock: [
    "Раздел {number} будет удалён при сохранении.",
    "Section {number} will be removed when you save.",
  ],
  blockTitle: ["Заголовок раздела", "Section title"],
  fileHeading: ["Приватные вложения", "Private attachments"],
  fileLabel: ["Выбрать вложения", "Choose attachments"],
  fileDrop: ["Перетащите файлы сюда", "Drag files here"],
  fileHelp: [
    "Файлы видны читателям с доступом. Если убрать файл из блока, он останется в конце статьи.",
    "Only readers with access see these files. Files removed from a block appear at the end of the article.",
  ],
  fileLoadError: ["Не удалось открыть файл.", "Could not open the file."],
  fileTooLarge: [
    "Размер вложения превышает допустимый предел.",
    "The attachment exceeds the upload limit.",
  ],
  removeFile: ["Убрать из загрузки", "Remove from upload"],
  translation: ["Язык текста", "Content language"],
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
  changeBlock: ["Изменить тип блока", "Change block type"],
  blockText: ["Текст", "Text"],
  blockSlider: ["Слайды", "Slides"],
  blockFeatures: ["Карточки", "Feature cards"],
  blockButtons: ["Кнопки", "Buttons"],
  blockMedia: ["Фото, видео или файл", "Image, video, or file"],
  blockLogotype: ["Логотип", "Logo"],
  addBlockText: ["Добавить текст", "Add text"],
  replaceBlockTitle: ["Заменить материал", "Replace material"],
  replaceBlockQuestion: [
    "При смене типа материал блока будет удалён.",
    "Changing the block type will remove its material.",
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
  materialFileInUse: [
    "Уберите файл из материала, прежде чем отменить загрузку.",
    "Remove the file from its block before canceling the upload.",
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
    "Выберите хотя бы один продукт для платного продолжения.",
    "Choose at least one product for the paid continuation.",
  ],
  linkedProducts: ["Продукты для доступа", "Access products"],
  chooseProducts: ["Выбрать продукты", "Choose products"],
  searchProducts: ["Поиск продуктов", "Search products"],
  selectedProducts: ["Выбрано", "Selected"],
  productLimit: ["Максимум продуктов", "Product limit"],
  manageProducts: [
    "Продукты можно добавить на странице «Продукты для публикаций» в разделе «Мои публикации».",
    "Add products on the Publication products page in My publications.",
  ],
  createProduct: ["Создать продукт", "Create product"],
  productList: ["Продукты профиля", "Profile products"],
  noProducts: [
    "У этого профиля пока нет продуктов для публикаций.",
    "This profile has no publication products yet.",
  ],
  productLoadError: [
    "Не удалось загрузить продукты профиля.",
    "Could not load this profile’s products.",
  ],
  productLoading: ["Загружаем продукты…", "Loading products…"],
  reuseProduct: [
    "Один продукт может открывать доступ к нескольким статьям этого профиля.",
    "One product can give access to several articles from this profile.",
  ],
  noStores: [
    "Создайте магазин, чтобы продавать доступ к публикациям.",
    "Create a store to sell access to publications.",
  ],
  createStore: ["Создать магазин", "Create store"],
  refreshStores: ["Обновить список магазинов", "Refresh stores"],
  store: ["Магазин", "Store"],
  chooseStore: ["Выберите магазин", "Choose a store"],
  noCurrencies: [
    "В магазинах пока нет доступных валют.",
    "No currencies are available in your stores yet.",
  ],
  chooseCurrency: ["Выберите валюту", "Choose a currency"],
  currency: ["Валюта", "Currency"],
  price: ["Цена", "Price"],
  priceInvalid: [
    "Введите положительную цену с точностью выбранной валюты.",
    "Enter a positive price within the selected currency’s precision.",
  ],
  productTitle: ["Название продукта", "Product name"],
  productDescription: ["Описание продукта", "Product description"],
  purchaseType: ["Тип покупки", "Purchase type"],
  oneOff: ["Разовая покупка", "One-time purchase"],
  subscription: ["Подписка", "Subscription"],
  interval: ["Период подписки", "Subscription interval"],
  week: ["Неделя", "Week"],
  month: ["Месяц", "Month"],
  year: ["Год", "Year"],
  productSaveError: [
    "Не удалось создать продукт. Проверьте поля и повторите.",
    "Could not create the product. Check the fields and try again.",
  ],
  productSaved: ["Продукт создан.", "Product created."],
  unavailableProduct: ["Недоступный продукт", "Unavailable product"],
  unavailableProducts: [
    "Уберите недоступные продукты перед сохранением платного доступа.",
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
