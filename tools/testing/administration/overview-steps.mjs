import { link } from "../authentication/session.mjs";

const admin = (page) => page.getByTestId("admin-v2-body");
const moduleNames = {
  "website-builder": "Website Builder",
  ecommerce: "Ecommerce",
};

function entries(page, variant) {
  return admin(page).locator(`[data-variant="${variant}"]:visible`);
}

function modelEntry(page, variant, module, model) {
  return entries(page, variant).and(
    page.locator(`[data-module="${module}"][data-model="${model}"]`),
  );
}

function adminPath(url) {
  // The Host redirects unlocalized admin links to its default language.
  return url.pathname.replace(/^\/[^/]+(?=\/admin(?:\/|$))/, "");
}

export async function openAdminOverviewModule(page, module) {
  await link(admin(page), moduleNames[module]).click();
  await entries(page, "admin-v2-card")
    .and(page.locator(`[data-module="${module}"]`))
    .first()
    .waitFor();
}

async function openModel(page, action, module, model, collection) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        new URL(response.url()).pathname === collection,
    ),
    action.click(),
  ]);
  const records = (await response.json()).data;
  await modelEntry(page, "admin-v2-table", module, model).waitFor();
  if (response.ok() && records?.length) {
    await modelEntry(page, "admin-v2-table-row", module, model)
      .nth(records.length - 1)
      .waitFor();
  }
  return { response, path: new URL(page.url()).pathname, records };
}

export function openAdminOverviewCard(page, module, model, collection) {
  const card = modelEntry(page, "admin-v2-card", module, model);
  return openModel(page, link(card, "Open model"), module, model, collection);
}

export function openAdminOverviewModel(page, module, model, collection) {
  const menuItem = modelEntry(page, "admin-v2-sidebar-item", module, model);
  return openModel(page, menuItem, module, model, collection);
}

export async function readAdminOverview(page) {
  const cards = await entries(page, "admin-v2-card").evaluateAll((items) =>
    items.map((card) => ({
      module: card.dataset.module,
      model: card.dataset.model,
      route: [...card.querySelectorAll("p")].find(
        (label) => label.innerText === "Route",
      )?.nextElementSibling?.innerText,
      href: card.querySelector("a[href]")?.href,
    })),
  );
  const tables = await entries(page, "admin-v2-table").evaluateAll((items) =>
    items.map(({ dataset }) => ({
      module: dataset.module,
      model: dataset.model,
    })),
  );
  const sidebar = await entries(page, "admin-v2-sidebar-item").evaluateAll(
    (items) =>
      items.map(({ dataset }) => ({
        module: dataset.module,
        model: dataset.model,
      })),
  );
  const rows = await entries(page, "admin-v2-table-row").evaluateAll((items) =>
    items.map((row) => ({
      module: row.dataset.module,
      model: row.dataset.model,
      recordId: row.dataset.id,
      id: [...row.querySelectorAll("article p")].find(
        (label) => label.innerText === "ID",
      )?.nextElementSibling?.innerText,
    })),
  );
  return {
    path: adminPath(new URL(page.url())),
    cards: cards.map((card) => ({
      ...card,
      href: card.href ? adminPath(new URL(card.href)) : null,
    })),
    tables,
    sidebar,
    rows,
  };
}
