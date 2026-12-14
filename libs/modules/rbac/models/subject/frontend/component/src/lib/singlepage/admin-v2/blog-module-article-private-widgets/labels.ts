const en = {
  title: "Private text blocks",
  help: "The roles below open all private text blocks in this article. File access is managed separately in Files.",
  publicHelp:
    "Use the table below for public introductory widgets. Keep private text out of public fields.",
  loading: "Loading blocks…",
  loadError: "Couldn’t load the private blocks.",
  retry: "Retry",
  role: "Choose a role",
  noRoles: "No role has access to these blocks.",
  roleHelp:
    "For paid content, choose a role that readers cannot get at registration.",
  grant: "Grant access",
  revoke: "Revoke",
  failed:
    "Couldn’t save changes. Check the role, title and text, then try again.",
  required:
    "Add text for each translation and enter a non-negative order number.",
  textRequired: "Add text for each translation you want to save.",
  empty: "No private text blocks yet.",
  add: "New private block",
  edit: "Edit",
  cancel: "Cancel",
  save: "Save changes",
  create: "Create and grant access",
  order: "Order in the private section",
  heading: "Block title (optional)",
  untitled: "Untitled block",
  text: "Private text",
  saving: "Saving…",
  removed:
    "This block no longer exists. Close the editor and refresh the list.",
};
const ru: typeof en = {
  title: "Приватные текстовые блоки",
  help: "Эти роли открывают все приватные текстовые блоки статьи. Доступ к файлам настраивается отдельно во вкладке Files.",
  publicHelp:
    "В таблице ниже можно добавить открытые виджеты для вводной части. Не вставляйте в них закрытый текст.",
  loading: "Загружаем блоки…",
  loadError: "Не удалось загрузить приватные блоки.",
  retry: "Повторить",
  role: "Выберите роль",
  noRoles: "Доступ к блокам пока не выдан ни одной роли.",
  roleHelp:
    "Для платных материалов выберите роль, которую нельзя получить при регистрации.",
  grant: "Выдать доступ",
  revoke: "Отозвать",
  failed: "Не удалось сохранить изменения. Проверьте роль, заголовок и текст.",
  required: "Заполните текст каждого перевода и укажите номер от нуля.",
  textRequired: "Заполните текст переводов, которые хотите сохранить.",
  empty: "В статье пока нет приватных текстовых блоков.",
  add: "Новый приватный блок",
  edit: "Изменить",
  cancel: "Отмена",
  save: "Сохранить изменения",
  create: "Создать и выдать доступ",
  order: "Порядок в закрытой части",
  heading: "Заголовок блока (необязательно)",
  untitled: "Блок без заголовка",
  text: "Закрытый текст",
  saving: "Сохраняем…",
  removed: "Блок удалён. Закройте редактор и обновите список.",
};
export function labels(language: string) {
  return language.split("-")[0] === "ru" ? ru : en;
}
