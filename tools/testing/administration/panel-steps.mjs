import { button, link } from "../authentication/session.mjs";

const admin = (page) => page.getByTestId("admin-v2-body");
const sidebar = (page) =>
  admin(page).locator('[data-component="admin-sidebar"]');
const toggle = (page) => button(sidebar(page), "Toggle sidebar");
const pageTable = (page) =>
  admin(page).locator(
    '[data-module="host"][data-model="page"][data-variant="admin-v2-table"]:visible',
  );
const pageRows = (page) =>
  pageTable(page).locator('[data-variant="admin-v2-table-row"]:visible');
const search = (page) => pageTable(page).getByPlaceholder("Search entities...");

function adminPath(url) {
  return url.pathname.replace(/^\/[^/]+(?=\/admin(?:\/|$))/, "");
}

export async function resizeAdminPanel(page, width, height) {
  await page.setViewportSize({ width, height });
}

export async function readAdminPanel(page, expanded) {
  const control = toggle(page);
  await control.and(page.locator(`[aria-expanded="${expanded}"]`)).waitFor();
  const panel = sidebar(page);
  return {
    path: adminPath(new URL(page.url())),
    width: page.viewportSize()?.width,
    expanded: await control.getAttribute("aria-expanded"),
    title: await panel.getByText("Admin Panel", { exact: true }).isVisible(),
    navigation: await link(panel, "Host").isVisible(),
    settings: await link(panel, "Settings").isVisible(),
  };
}

export async function toggleAdminPanel(page) {
  await toggle(page).click();
}

export async function selectAdminPanelPage(page) {
  const first = pageRows(page).first();
  await first.waitFor();
  const id = await first
    .getByText("ID", { exact: true })
    .evaluate((label) => label.nextElementSibling?.innerText);
  if (!id) throw new Error("The Host Pages table has no displayed ID");
  await search(page).fill(id);
  await pageRows(page).nth(1).waitFor({ state: "detached" });
  await pageRows(page).filter({ hasText: id }).waitFor();
  return id;
}

export async function readAdminPanelPage(page) {
  await pageRows(page).first().waitFor();
  return {
    path: adminPath(new URL(page.url())),
    search: await search(page).inputValue(),
    ids: await pageRows(page).evaluateAll((rows) =>
      rows.map((row) => {
        const label = [...row.querySelectorAll("article p")].find(
          (field) => field.innerText === "ID",
        );
        return label?.nextElementSibling?.innerText;
      }),
    ),
  };
}

export async function openAdminPanelSettings(page) {
  await link(sidebar(page), "Settings").click();
  await page.waitForURL((url) => adminPath(url) === "/admin/settings");
  const heading = admin(page)
    .getByTestId("settings-page")
    .getByRole("heading", { name: "Настройки", exact: true });
  await heading.waitFor();
  return {
    path: adminPath(new URL(page.url())),
    heading: await heading.innerText(),
  };
}

export async function openAdminPanelHostPages(page) {
  await link(sidebar(page), "Host").click();
  await page.waitForURL((url) => adminPath(url) === "/admin/host");
  await link(sidebar(page), "page").click();
  await page.waitForURL((url) => adminPath(url) === "/admin/host/page");
  await pageTable(page).waitFor();
}
