import { button, link, visit } from "../authentication/session.mjs";

function dashboard(page) {
  return page.locator('section[data-variant="admin"]');
}

function panel(page, module) {
  return dashboard(page).locator(
    `[data-module="${module}"][data-component="admin"]`,
  );
}

function waitForRead(page, path) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname === path,
  );
}

export async function openAdminDashboardPage(page) {
  await visit(page, "/ru");
  await button(page, "Admin").waitFor();
}

export async function readAdminDashboard(page) {
  return {
    open: await dashboard(page).isVisible(),
    host: await panel(page, "host").isVisible(),
    billing: await panel(page, "billing").isVisible(),
  };
}

export async function openAdminDashboard(page) {
  // Menu items move during opening. Select from the keyboard, as on the trigger.
  await page.waitForLoadState("load");
  await button(page, "Admin").press("Enter");
  const adminV2 = page.getByRole("menuitem", { name: "Admin V2", exact: true });
  const adminV2Href = await adminV2.getAttribute("href");
  await page
    .getByRole("menuitem", { name: "Admin V1", exact: true })
    .press("Enter");
  await panel(page, "host").waitFor();
  return adminV2Href;
}

export async function openAdminDashboardHostPages(page) {
  const host = panel(page, "host");
  const [response] = await Promise.all([
    waitForRead(page, "/api/host/pages"),
    button(host, "page").click(),
  ]);
  const row = host
    .locator('[data-model="page"][data-variant="admin-table-row"]')
    .first();
  if (!response.ok() || !(await response.json()).data.length)
    return { response, rowId: null };
  await row.waitFor();
  return { response, rowId: await row.getAttribute("data-id") };
}

export async function openAdminDashboardBillingModel(page, model) {
  await button(dashboard(page), "billing").click();
  const billing = panel(page, "billing");
  const [response] = await Promise.all([
    waitForRead(page, `/api/billing/${model}s`),
    button(billing, model).click(),
  ]);
  const title = model === "wallet" ? "Wallets" : "Transactions";
  const table = billing.getByRole("region", { name: title, exact: true });
  await table.getByRole("heading", { name: title, exact: true }).waitFor();
  if (!response.ok() || !(await response.json()).data.length)
    return { response, row: null };
  const record = table.getByRole("article").first().getByRole("link");
  await record.waitFor();
  return {
    response,
    row: {
      id: await record.innerText(),
      href: await record.getAttribute("href"),
    },
  };
}

export async function openAdminDashboardRecord(page, model, id) {
  const title = model === "wallet" ? "Wallet" : "Transaction";
  const [response] = await Promise.all([
    waitForRead(page, `/api/billing/${model}s/${id}`),
    link(panel(page, "billing"), id).click(),
  ]);
  const dialog = page.getByRole("dialog", {
    name: `Edit ${title}`,
    exact: true,
  });
  await dialog
    .getByRole("heading", { name: `Update ${title}`, exact: true })
    .waitFor();
  const recordId = dialog.getByText(id, { exact: true });
  await recordId.waitFor();
  const field = dialog.getByLabel(model === "wallet" ? "Variant" : "Purpose", {
    exact: true,
  });
  return {
    response,
    id: await recordId.innerText(),
    path: new URL(page.url()).pathname,
    value: await field.inputValue(),
  };
}
