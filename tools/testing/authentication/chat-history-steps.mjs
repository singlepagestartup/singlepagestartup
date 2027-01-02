import { button, visit } from "./session-ui.mjs";

function inbox(page) {
  return page.getByRole("navigation", { name: "Чаты" });
}

function composer(page) {
  return page.getByRole("textbox", { name: "Сообщение", exact: true });
}

export async function openHistoryChat(page, title) {
  await visit(page, "/ru/social/chats");
  await inbox(page).getByRole("link").filter({ hasText: title }).click();
  // A single-thread chat briefly shows a composer before opening its thread.
  // Sending there would lose the draft when the thread replaces that view.
  await page.waitForURL("**/social/chats/*/threads/*", { timeout: 120000 });
  await composer(page).waitFor();
  await timeline(page)
    .or(page.getByText("Сообщений пока нет", { exact: true }))
    .waitFor();
}

export async function readEmptyInbox(page) {
  await visit(page, "/ru/social/chats");
  await inbox(page).getByText("Чатов пока нет").waitFor();
  return inbox(page).getByRole("link").count();
}

async function participants(page) {
  await button(page, "Настройки чата").click();
  const dialog = page.getByRole("dialog", { name: "Настройки чата" });
  await dialog.getByRole("button", { name: /^Участники/ }).click();
  return dialog;
}

export async function inviteToChat(page, recipient, history) {
  const dialog = await participants(page);
  await dialog.getByPlaceholder("Поиск участников").fill(recipient);
  const allowHistory = dialog.getByRole("checkbox", {
    name: /Открыть новому участнику прежние сообщения и вложения/,
  });
  const defaultHistory = await allowHistory.isChecked();
  if (history === "all") await allowHistory.check();
  await button(dialog, "Добавить участника").click();
  await button(dialog, "Удалить участника").waitFor();
  await button(dialog, "Закрыть настройки").click();
  return defaultHistory;
}

export async function revokeChatAccess(page) {
  const dialog = await participants(page);
  await button(dialog, "Удалить участника").click();
  await button(page, "Удалить").click();
  await button(dialog, "Участники (1)").waitFor();
  await button(dialog, "Закрыть настройки").click();
}

export async function deleteHistoryChat(page) {
  await button(page, "Настройки чата").click();
  await button(page, "Удалить чат").click();
  await button(page, "Delete chat").click();
  await page.waitForURL("**/social/chats");
}

export async function dropChatFiles(page, text, files) {
  const input = composer(page);
  await input.fill(text);
  await input.drop({ files });
  const attachments = page.getByRole("list", { name: "Прикреплённые файлы" });
  await attachments.waitFor();
  const buttons = attachments.getByRole("button", { name: /^Убрать файл / });
  return {
    text: await input.inputValue(),
    files: await buttons.evaluateAll((nodes) =>
      nodes.map((node) =>
        node.getAttribute("aria-label").slice("Убрать файл ".length),
      ),
    ),
  };
}

export async function removeDraftAttachment(page, name) {
  await button(page, "Убрать файл " + name).click();
}

export async function sendChatMessage(page, text, attachment) {
  if (attachment) {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      button(page, "Прикрепить файлы").click(),
    ]);
    await picker.setFiles(attachment);
  }
  await composer(page).fill(text);
  await submitChatDraft(page, text);
}

export async function submitChatDraft(page, text) {
  await button(page, "Отправить сообщение").click();
  await timeline(page).getByText(text, { exact: true }).waitFor();
}

export async function closeChatAttachment(page) {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
}

function timeline(page) {
  return page.getByRole("log", { name: "Сообщения" });
}

export async function readThreadMessages(page) {
  return timeline(page).getByRole("article").allInnerTexts();
}

export async function readChatHistory(page) {
  await timeline(page).getByRole("article").first().waitFor();
  return {
    messages: await timeline(page).innerText(),
    screen: await page.locator("body").innerText(),
  };
}
