/**
 * BDD Scenario: administrator follows saved association endpoints (#240, 0271-01).
 * Given: an Order line with a Transaction reference, a self-relation between two Transactions,
 * different wallet roles, reverse File and Wallet ownership and an Execution input Message.
 * When: the administrator opens the actual related records and follows each endpoint arrow.
 * Then: every association and endpoint ID matches its saved record, roles remain distinct from either side,
 * and the failed Execution has no editable decision input while its Message association remains editable.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";
import {
  assertIds,
  checkActions,
  openRelations,
  relationScenario,
  relationTable,
} from "./relations.mjs";

async function referenceRecords(page, _origin, fixture) {
  const {
    subject,
    order,
    line,
    charge,
    source,
    target,
    peer,
    provider,
    providerRole,
    subjectTransaction,
    ownedFile,
    walletOwner,
    fileOwner,
    execution,
    message,
    executionLink,
  } = fixture;
  const open = async (module, model, record, tab) =>
    (await openRelations(page, module, model, record, tab)).panel;
  const transactions = await open("rbac", "subject", subject, "Transactions");
  const subjectTransactions = relationTable(
    page,
    "rbac",
    "subjects-to-billing-module-transactions",
  );
  const associations = await subjectTransactions.rows(transactions, 1);
  assertIds(associations, [subjectTransaction.id]);
  assert.equal(associations[0].values.Variant, "settlement-provider");

  const productPanel = await open("ecommerce", "order", order, "Products");
  const lines = relationTable(page, "ecommerce", "orders-to-products");
  assertIds(await lines.rows(productPanel, 1), [line.id]);
  const openedLine = await lines.edit(productPanel, line.id);
  await steps.relationTabs(openedLine.editor);
  const nested = (
    await steps.relationOpenTab(page, openedLine.editor, "Transactions")
  ).panel;
  const charges = relationTable(
    page,
    "ecommerce",
    "orders-to-products-to-billing-module-transactions",
  );
  assertIds(await charges.rows(nested, 1), [charge.id]);
  await charges.endpoints(nested, charge.id, [
    ["Transaction", "billing", "transaction", source],
  ]);

  const peers = relationTable(page, "billing", "transactions-to-transactions");
  for (const [parent, other] of [
    [source, target],
    [target, source],
  ]) {
    const panel = await open("billing", "transaction", parent, "Transactions");
    const rows = await peers.rows(panel, 1);
    assertIds(rows, [peer.id]);
    checkActions(rows[0], true);
    assert.ok(await steps.relationCanCreate(panel));
    const href = await steps.relationPeerHref(
      peers.row(panel, peer.id),
      other.id,
    );
    assert.ok(href.endsWith(`/billing/transaction/${other.id}`));
    await peers.endpoints(panel, peer.id, [
      ["Source Transaction", "billing", "transaction", source],
      ["Target Transaction", "billing", "transaction", target],
    ]);
  }
  const wallet = await open("billing", "wallet", provider, "Transactions");
  const allocations = relationTable(page, "billing", "transactions-to-wallets");
  const roles = await allocations.rows(wallet, 1);
  assertIds(roles, [providerRole.id]);
  assert.equal(roles[0].values.Variant, "provider");
  await allocations.endpoints(wallet, providerRole.id, [
    ["Wallet", "billing", "wallet", provider],
    ["Transaction", "billing", "transaction", source],
  ]);
  for (const [module, model, name, value, owner, label] of [
    [
      "billing",
      "wallet",
      "subjects-to-billing-module-wallets",
      provider,
      walletOwner,
      "Wallet",
    ],
    [
      "file-storage",
      "file",
      "subjects-to-file-storage-module-files",
      ownedFile,
      fileOwner,
      "File",
    ],
  ]) {
    const panel = await open(module, model, value, "Subjects");
    const owners = relationTable(page, "rbac", name);
    assertIds(await owners.rows(panel, 1), [owner.id]);
    await owners.endpoints(panel, owner.id, [
      ["Subject", "rbac", "subject", subject],
      [label, module, model, value],
    ]);
  }

  const inputs = relationTable(
    page,
    "rbac",
    "executions-to-social-module-messages",
  );
  for (const [module, model, record, title] of [
    ["rbac", "execution", execution, "Messages"],
    ["social", "message", message, "Executions"],
  ]) {
    const panel = await open(module, model, record, title);
    const rows = await inputs.rows(panel, 1);
    assertIds(rows, [executionLink.id]);
    assert.equal(rows[0].values.Variant, "input");
    checkActions(rows[0], true);
    assert.ok(await steps.relationCanCreate(panel));
    await inputs.endpoints(panel, executionLink.id, [
      ["Execution", "rbac", "execution", execution, true],
      ["Message", "social", "message", message],
    ]);
  }
}

export function adminReferences(visitors, administrator) {
  return relationScenario(
    visitors,
    administrator,
    "references",
    referenceRecords,
  );
}
