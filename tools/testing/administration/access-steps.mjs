import {
  button,
  link,
  submit,
  submitLogin,
  visit,
} from "../authentication/session.mjs";

const signIn = "/rbac/subject/authentication/email-and-password";
const admin = "/admin/host/page";
const toolbar = (page, language) =>
  page.getByRole("navigation", {
    name: language === "ru" ? "Администрирование" : "Administration",
  });
const accountMenu = (page, language) =>
  page.getByRole("button", {
    name: language === "ru" ? /меню аккаунта/ : /account menu/,
  });
const dashboard = (page) => page.getByTestId("admin-v2-body");
const legacy = (page) => page.locator('section[data-variant="admin"]');

export function adminAccessRoutes() {
  return ["ru", "en"].map((language) => ({
    language,
    publicPath: `/${language}/ecommerce`,
    adminPath: `/${language}${admin}`,
    returnTo: admin,
    signInPath: `/${language}${signIn}`,
  }));
}

export async function openAdminAccessPublic(page, route, authenticated) {
  await visit(page, route.publicPath);
  const entry = authenticated
    ? accountMenu(page, route.language)
    : link(page, route.language === "ru" ? "Войти" : "Sign in");
  await entry.waitFor();
}

export async function openAdminAccessProtected(page, route) {
  await visit(page, route.adminPath);
}

export async function readAdminAccessControls(page, route) {
  return {
    path: new URL(page.url()).pathname,
    toolbar: await toolbar(page, route.language).isVisible(),
    legacy: await legacy(page).isVisible(),
    dashboard: await dashboard(page).isVisible(),
  };
}

export async function openAdminAccessLegacy(page, route) {
  await button(toolbar(page, route.language), "Admin").click();
  await page.getByRole("menuitem", { name: "Admin V1", exact: true }).click();
  const panel = legacy(page);
  await panel.waitFor();
  const hostPage = button(panel, "page");
  await hostPage.waitFor();
  return {
    path: new URL(page.url()).pathname,
    hostPage: await hostPage.isEnabled(),
  };
}

export async function readAdminAccessSignIn(page, route) {
  const ru = route.language === "ru";
  await page.getByLabel(ru ? "Электронная почта" : "Email").waitFor();
  await button(page, ru ? "Войти" : "Sign in").waitFor();
  const location = new URL(page.url());
  return {
    path: location.pathname,
    returnTo: location.searchParams.get("returnTo"),
    dashboard: await dashboard(page).isVisible(),
  };
}

export async function submitAdminAccessSignIn(page, route, account) {
  if (route.language === "ru") {
    await submitLogin(page, account);
  } else {
    await page.getByLabel("Email").fill(account.email);
    await page
      .getByRole("textbox", { name: /^Password(?: |$)/ })
      .fill(account.password);
    await submit(page, "Sign in", "authentication", 201);
  }
  await page.waitForURL(route.adminPath);
}

export async function readAdminAccessDashboard(page) {
  const body = dashboard(page);
  await body.waitFor();
  const addPage = button(body, "Add new");
  await addPage.waitFor();
  return {
    path: new URL(page.url()).pathname,
    addPage: await addPage.isEnabled(),
  };
}

export async function signOutAdminAccess(page, route) {
  await accountMenu(page, route.language).click();
  await page
    .getByRole("menuitem", {
      name: route.language === "ru" ? "Выйти" : "Sign out",
      exact: true,
    })
    .click();
}
