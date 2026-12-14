const en = {
  title: "Private lesson files",
  loading: "Loading private files…",
  loadError: "Couldn’t load private files.",
  retry: "Retry",
  empty: "This lesson has no private files yet.",
  help: "Role changes apply to the file in every article that links to it.",
  publicFiles:
    "Upload private materials here. Files selected in the table below retain their public access.",
  registration:
    "For paid lessons, choose a role that readers cannot get at registration.",
  role: "Choose a role for upload or to grant access",
  file: "File to upload privately",
  upload: "Upload and grant access",
  uploading: "Uploading…",
  uploadError: "Couldn’t upload the file.",
  uploadTooLarge: "The file exceeds the upload limit.",
  grant: "Grant access to selected role",
  revoke: "Revoke access",
  pending: "Saving…",
  accessError: "Couldn’t change access to this file.",
  noRoles: "No roles have access.",
  partial: "Partial access",
};

const ru: typeof en = {
  title: "Приватные файлы урока",
  loading: "Загружаем приватные файлы…",
  loadError: "Не удалось загрузить список приватных файлов.",
  retry: "Повторить",
  empty: "У этого урока пока нет приватных файлов.",
  help: "Изменения доступа действуют во всех статьях, к которым прикреплён файл.",
  publicFiles:
    "Загружайте приватные материалы здесь. Файлы, выбранные в таблице ниже, сохраняют публичный доступ.",
  registration:
    "Для платных уроков выберите роль, которую нельзя получить при регистрации.",
  role: "Выберите роль для загрузки файла или выдачи доступа",
  file: "Файл для приватной загрузки",
  upload: "Загрузить и выдать доступ",
  uploading: "Загружаем…",
  uploadError: "Не удалось загрузить файл.",
  uploadTooLarge: "Размер файла превышает лимит загрузки.",
  grant: "Выдать доступ выбранной роли",
  revoke: "Отозвать доступ",
  pending: "Сохраняем…",
  accessError: "Не удалось изменить доступ к файлу.",
  noRoles: "Доступ не выдан ни одной роли.",
  partial: "Частичный доступ",
};

export function labels(language: string) {
  return language.split("-")[0] === "ru" ? ru : en;
}
