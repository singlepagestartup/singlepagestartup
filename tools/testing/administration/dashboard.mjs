/**
 * BDD Scenario: administrator opens billing records from the public dashboard (#240).
 * Given: an authenticated administrator and existing Pages, Wallets and Transactions.
 * When: the administrator opens Admin V1, selects Host Pages, switches to Billing
 * and follows Wallet and Transaction ID links from their lists.
 * Then: Host and Billing load their own records, and each ID link opens the
 * matching saved record in Admin V2 with its actual field value.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";

async function readResponse(response, origin, path) {
  assert.equal(response.status(), 200);
  const url = new URL(response.url());
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, path);
  return (await response.json()).data;
}

export async function adminDashboard(visitors, account) {
  const { page } = await visitors.arrive();
  const origin = visitors.servers.api;
  await steps.adminSignIn(page, account);
  await steps.openAdminDashboardPage(page);
  assert.deepEqual(await steps.readAdminDashboard(page), {
    open: false,
    host: false,
    billing: false,
  });
  assert.equal(await steps.openAdminDashboard(page), "/ru/admin");
  assert.deepEqual(await steps.readAdminDashboard(page), {
    open: true,
    host: true,
    billing: false,
  });

  const host = await steps.openAdminDashboardHostPages(page);
  const pages = await readResponse(host.response, origin, "/api/host/pages");
  assert.ok(host.rowId, "The Host Pages panel contains no saved page");
  assert.ok(pages.some(({ id }) => id === host.rowId));

  for (const [model, field] of [
    ["wallet", "variant"],
    ["transaction", "purpose"],
  ]) {
    if (model === "transaction") {
      await steps.openAdminDashboardPage(page);
      await steps.openAdminDashboard(page);
    }
    const listed = await steps.openAdminDashboardBillingModel(page, model);
    const path = `/api/billing/${model}s`;
    const records = await readResponse(listed.response, origin, path);
    assert.deepEqual(await steps.readAdminDashboard(page), {
      open: true,
      host: false,
      billing: true,
    });
    assert.ok(
      listed.row,
      `The Billing ${model} list must contain a saved record`,
    );
    const { id, href } = listed.row;
    assert.match(id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    const entry = records.find((item) => item.id === id);
    assert.ok(
      entry,
      `The displayed ${model} is missing from the list response`,
    );
    assert.equal(href, `/ru/admin/billing/${model}/${encodeURIComponent(id)}`);

    const opened = await steps.openAdminDashboardRecord(page, model, id);
    const record = await readResponse(opened.response, origin, `${path}/${id}`);
    assert.equal(opened.path, href);
    assert.equal(record.id, id);
    assert.equal(opened.id, record.id);
    assert.equal(opened.value, String(record[field] ?? ""));
  }
}
