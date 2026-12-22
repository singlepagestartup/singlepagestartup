/**
 * BDD Scenario: sidebar navigation in Admin V2 (#240, 0308-01).
 * Given: an administrator at 320 px with a saved Host Page selected.
 * When: the administrator opens and closes the sidebar, follows Settings,
 * and returns to Host Pages at desktop width.
 * Then: the navigation labels appear only when expanded, both destinations
 * are usable through the sidebar, and toggling preserves the selected Page.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";

async function checkPanel(page, path, width, expanded) {
  assert.deepEqual(await steps.readAdminPanel(page, expanded), {
    path,
    width,
    expanded: String(expanded),
    title: expanded,
    navigation: expanded,
    settings: expanded,
  });
}

async function checkSelectedPage(page, id) {
  assert.deepEqual(await steps.readAdminPanelPage(page), {
    path: "/admin/host/page",
    search: id,
    ids: [id],
  });
}

export async function adminPanel(visitors, account) {
  const { page } = await visitors.arrive();
  const mobile = 320;
  const desktop = 1280;
  const pages = "/admin/host/page";
  await steps.resizeAdminPanel(page, mobile, 720);
  await steps.adminSignIn(page, account);
  await checkPanel(page, pages, mobile, false);

  const mobileSelection = await steps.selectAdminPanelPage(page);
  await checkSelectedPage(page, mobileSelection);
  await steps.toggleAdminPanel(page);
  await checkPanel(page, pages, mobile, true);
  await checkSelectedPage(page, mobileSelection);
  await steps.toggleAdminPanel(page);
  await checkPanel(page, pages, mobile, false);
  await checkSelectedPage(page, mobileSelection);

  await steps.toggleAdminPanel(page);
  await checkPanel(page, pages, mobile, true);
  assert.deepEqual(await steps.openAdminPanelSettings(page), {
    path: "/admin/settings",
    heading: "Настройки",
  });

  await steps.resizeAdminPanel(page, desktop, 800);
  await checkPanel(page, "/admin/settings", desktop, true);
  await steps.openAdminPanelHostPages(page);
  await checkPanel(page, pages, desktop, true);
  const desktopSelection = await steps.selectAdminPanelPage(page);
  await checkSelectedPage(page, desktopSelection);
  await steps.toggleAdminPanel(page);
  await checkPanel(page, pages, desktop, false);
  await checkSelectedPage(page, desktopSelection);
  await steps.toggleAdminPanel(page);
  await checkPanel(page, pages, desktop, true);
  await checkSelectedPage(page, desktopSelection);

  assert.deepEqual(await steps.openAdminPanelSettings(page), {
    path: "/admin/settings",
    heading: "Настройки",
  });
}
