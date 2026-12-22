import { button, link } from "./session-ui.mjs";

const settingsNav = (page) =>
  page.getByRole("navigation", { name: "Настройки" });
const settingsHeading = (page) =>
  page.getByRole("heading", { name: "Настройки аккаунта", exact: true });
const pathname = (page) => new URL(page.url()).pathname;

export function accountSettingsRoutes() {
  return {
    settings: "/ru/rbac/subjects/settings",
    orders: "/ru/rbac/subjects/orders",
    chats: "/ru/social/chats",
    privacy: "/ru/privacy",
    signIn: "/ru/rbac/subject/authentication/email-and-password",
  };
}

export async function openAccountSettings(page) {
  await page.getByRole("button", { name: /меню аккаунта/ }).click();
  await page.getByRole("menuitem", { name: "Настройки", exact: true }).click();
  await settingsHeading(page).waitFor();
  await settingsNav(page).waitFor();
  return {
    path: pathname(page),
    projects: await link(settingsNav(page), "Мои проекты").count(),
  };
}

export async function reopenAccountSettings(page, path) {
  await page.goto(path, { waitUntil: "domcontentloaded", timeout: 120000 });
  await settingsNav(page).waitFor();
}

export async function openAccountSettingsLink(page, destination) {
  const labels = {
    orders: "Заказы",
    chats: "Чаты",
    privacy: "как обрабатываются и хранятся ваши материалы",
  };
  if (destination === "privacy") {
    await button(settingsNav(page), "Данные и конфиденциальность").click();
    await page.getByRole("heading", { name: "Материалы и удаление" }).waitFor();
  }
  const scope = destination === "privacy" ? page : settingsNav(page);
  const entry = link(scope, labels[destination]);
  const href = await entry.getAttribute("href");
  await Promise.all([
    page.waitForURL(new URL(href, page.url()).href),
    entry.click(),
  ]);
  if (destination === "orders") {
    await page.getByRole("heading", { name: "Заказы", exact: true }).waitFor();
  }
  if (destination === "chats") {
    await page.getByRole("navigation", { name: "Чаты", exact: true }).waitFor();
  }
  // The privacy link is checked through navigation to its localized address;
  // Singlepage has no seeded privacy document whose content we could check.
  return { href, path: pathname(page) };
}

export async function readAccountEmail(page) {
  await button(settingsNav(page), "Способы входа").click();
  const identity = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Почта и пароль", exact: true }),
  });
  await identity.waitFor();
  return identity.getByRole("paragraph").innerText();
}

export async function submitAccountSignOut(page) {
  await button(page, "Выйти").click();
}

export async function readAccountSignIn(page) {
  const email = page.getByLabel("Электронная почта");
  await email.waitFor();
  await button(page, "Войти").waitFor();
  return {
    path: pathname(page),
    settings: await settingsHeading(page).count(),
    email: await email.inputValue(),
    screen: await page.locator("body").innerText(),
  };
}

export async function reopenSignedOutSettings(page, path) {
  await page.goto(path, { waitUntil: "domcontentloaded", timeout: 120000 });
  return readAccountSignIn(page);
}
