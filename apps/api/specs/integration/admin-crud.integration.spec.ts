/**
 * Given a wildcard-authorized Subject, an ordinary reader, and a posted Billing operation.
 * When the Subject edits records and changes exact GET grants through the standard HTTP interface.
 * Then list metadata, detail access and mutations follow the same RBAC permissions.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

it("serves standard CRUD and exact record grants, including previously closed collections", () => {
  const script = String.raw`
import { purgeFixture } from "./tools/testing/purge-fixture";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { signJwt } from "@sps/backend-utils";
import { API_SERVICE_URL, FILE_STORAGE_FOLDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { createAppAssembly, createConsistencyRuntime, defaultAppAssembly, ExceptionFilter, registerRecordRoute, withConsistencyTransaction } from "@sps/shared-backend-api";
import { getDrizzle, getPostgresClient } from "@sps/shared-backend-database-config";
import { createService as createSubject, configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { bootstrap as bootstrapStage } from "@sps/crm/models/stage/backend/app/api/src/lib/bootstrap";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { Provider as KVProvider } from "@sps/providers-kv";
import { api as subjects } from "@sps/rbac/models/subject/sdk/server";
import { api as blogModuleArticleApi } from "@sps/blog/models/article/sdk/server";
import { Hono } from "hono";
import { createService as createTask } from "@sps/crm/models/task/backend/app/api/src/lib/bootstrap";
import { api as walletLinks } from "@sps/billing/relations/transactions-to-wallets/sdk/server";
import { api as stages } from "@sps/crm/models/stage/sdk/server";
import { api as funnels } from "@sps/crm/models/funnel/sdk/server";
import { api as funnelStages } from "@sps/crm/relations/funnels-to-stages/sdk/server";
import { api as tasks } from "@sps/crm/models/task/sdk/server";
import { api as tasksToStages } from "@sps/crm/relations/tasks-to-stages/sdk/server";
import { api as steps } from "@sps/crm/models/step/sdk/server";
import { api as sources } from "@sps/knowledge/models/source/sdk/server";
import { api as chunks } from "@sps/knowledge/models/chunk/sdk/server";
import { api as files } from "@sps/file-storage/models/file/sdk/server";
import { app, apiModules } from "./apps/api/app";
import { removeFixtureWalletPayments } from "./tools/testing/wallet-payment-fixture";

const subject = createSubject(defaultAppAssembly);
const rbac = subject.module;
const billing = subject.modules.billing;
const crm = subject.modules.crm;
const knowledge = subject.modules.knowledge;
const taskRecords = createTask(defaultAppAssembly);
const marker = process.env.SPS_ADMIN_CRUD_FIXTURE;
const filter = (column, value) => ({ filters: { and: [{ column, method: "eq", value }] } });
const cleanup = [];
const defer = (action) => cleanup.push(action);
const record = async (service, data) => {
  const row = await service.create({ data });
  defer(() => purgeFixture(service.repository, row.id));
  return row;
};
const token = (subjectId) => signJwt({ subjectId, type: "access", lifetimeInSeconds: 300 }, RBAC_JWT_SECRET);
const assertStatus = async (response, expected) => {
  assert.equal(response.status, expected, await response.clone().text());
  return (await response.json()).data;
};
const body = (data) => {
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  return form;
};
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (new URL(request.url).origin === API_SERVICE_URL) return app.request(request);
  return originalFetch(input, init);
};

try {
  const { permission, rolesToPermissions } = rbac.role.module;
  const rootPermission = await permission.resolveRootPermission("HTTP");
  assert(rootPermission, "The connected development database must contain its seeded wildcard Permission");
  const rootRole = await record(rbac.role, { slug: marker + "-root", title: marker + "-root" });
  await record(rolesToPermissions, { roleId: rootRole.id, permissionId: rootPermission.id });
  const administrator = await record(subject, {slug: marker + "-admin"});
  const identity = await record(rbac.identity, { email: marker + "@example.test" });
  await record(rbac.subjectsToIdentities, { subjectId: administrator.id, identityId: identity.id });
  await record(rbac.subjectsToRoles, { subjectId: administrator.id, roleId: rootRole.id });
  const visitor = await record(subject, {slug: marker + "-visitor"});
  const adminJwt = await token(administrator.id);
  const userJwt = await token(visitor.id);
  const options = { headers: { Authorization: "Bearer " + adminJwt } };
  const guestOptions = { headers: { Authorization: "Bearer " + userJwt } };
  const request = (path, method, data, headers = options.headers) => app.request(path, {
    method, headers, ...(data !== undefined ? { body: body(data) } : {}),
  });
  const ownSubjectPath = "/api/rbac/subjects/" + visitor.id;
  await subject.protectedContent.removeRecordPermissions([ownSubjectPath]);
  assert.equal((await request(ownSubjectPath,"GET",undefined,guestOptions.headers)).status,403);
  const mePath = "/api/rbac/subjects/authentication/me";
  assert.equal((await assertStatus(await request(mePath,"GET",undefined,guestOptions.headers),200)).id,visitor.id);

  // The reader can open one archived product but has no grant for its active
  // detail. An unrelated public product must not affect trash pagination.
  const products = subject.modules.ecommerce.product;
  const collection = "/api/ecommerce/products";
  const trash = collection + "/trash";
  const privateProduct = await record(products, { slug: marker + "-restricted", adminTitle: marker + "-restricted" });
  const otherProduct = await record(products, { slug: marker + "-other", adminTitle: marker + "-other" });
  const visible = trash + "/" + privateProduct.id;
  const other = trash + "/" + otherProduct.id;
  await subject.protectedContent.removeRecordPermissions([collection + "/" + privateProduct.id]);
  const reader = await record(rbac.role, { slug: marker + "-reader", title: marker + "-reader" });
  await record(rbac.subjectsToRoles, { subjectId: visitor.id, roleId: reader.id });
  for (const path of [trash, trash + "/count", visible]) {
    const existing = await permission.resolveByRoute({ permission: { route: path, method: "GET", type: "HTTP" }, exactOnly: true });
    const right = existing.permission ?? await record(permission, { path, method: "GET", type: "HTTP" });
    await record(rolesToPermissions, { roleId: reader.id, permissionId: right.id });
  }
  const readAsVisitor = (url) => request(url, "GET", undefined, guestOptions.headers);
  await assertStatus(await readAsVisitor(collection + "/" + privateProduct.id), 403);
  await assertStatus(await readAsVisitor(visible), 404);

  // DELETE permission for one product cannot authorize the cascade resource.
  const active = collection + "/" + privateProduct.id;
  const cascade = collection + "/cascade/" + privateProduct.id;
  const removeAsVisitor = (url) => request(url, "DELETE", undefined, guestOptions.headers);
  const ordinaryDelete = await record(permission, { path: active, method: "DELETE", type: "HTTP" });
  await record(rolesToPermissions, { roleId: reader.id, permissionId: ordinaryDelete.id });
  await assertStatus(await removeAsVisitor(active + "?cascade=true"), 400);
  await assertStatus(await request(active, "DELETE", { cascade: true }, guestOptions.headers), 400);
  await assertStatus(await removeAsVisitor(cascade), 403);
  const privateDelete = await record(permission, { path: cascade, method: "DELETE", type: "HTTP" });
  await assertStatus(await removeAsVisitor(cascade), 403);
  await assertStatus(await request(cascade, "DELETE", undefined, {}), 403);
  const operator = await record(rbac.role, { slug: marker + "-operator", title: marker + "-operator" });
  await record(rolesToPermissions, { roleId: operator.id, permissionId: privateDelete.id });
  await assertStatus(await removeAsVisitor(cascade), 403);
  await record(rbac.subjectsToRoles, { subjectId: visitor.id, roleId: operator.id });
  // Access now succeeds. An unconfigured resource refuses the operation
  // without silently deleting only the parent.
  await assertStatus(await removeAsVisitor(cascade), 409);
  await assertStatus(await removeAsVisitor(collection + "/cascade/" + otherProduct.id), 403);
  assert.equal((await assertStatus(await request(active, "GET"), 200)).id, privateProduct.id);
  const removed = await assertStatus(await removeAsVisitor(active), 200);
  await assertStatus(await request(collection + "/" + otherProduct.id, "DELETE"), 200);
  assert.equal((await assertStatus(await readAsVisitor(visible), 200)).id, privateProduct.id);
  // An unassigned permission must neither expose a row nor lock out root.
  await record(permission, { path: other, method: "GET", type: "HTTP" });
  await assertStatus(await readAsVisitor(other), 403);
  await assertStatus(await request(other, "GET", undefined, {}), 403);
  assert.equal((await assertStatus(await request(other, "GET"), 200)).id, otherProduct.id);
  assert.equal(await assertStatus(await readAsVisitor(trash + "/count"), 200), 1);
  assert.deepEqual((await assertStatus(await readAsVisitor(trash + "?limit=1"), 200)).map((row) => row.id), [privateProduct.id]);
  assert.deepEqual(await assertStatus(await readAsVisitor(trash + "?limit=1&offset=1"), 200), []);
  for (const [method, path] of [["DELETE", visible], ["POST", visible + "/restore"]]) {
    await assertStatus(await app.request(path, {
      method,
      headers: { ...guestOptions.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ deletedAt: removed.deletedAt, ...(method === "DELETE" ? { confirm: true } : {}) }),
    }), 403);
  }
  assert.equal((await assertStatus(await readAsVisitor(visible), 200)).id, privateProduct.id);

  // A grant for one article authorizes only the opted-in SDK operation on it.
  const article = await record(subject.modules.blog.article, { slug: marker + "-article" });
  const articlePath = "/api/blog/articles/" + article.id;
  const articleCascade = "/api/blog/articles/cascade/" + article.id;
  const cascadeArticle = await record(permission, { path: articleCascade, method: "DELETE", type: "HTTP" });
  await record(rolesToPermissions, { roleId: operator.id, permissionId: cascadeArticle.id });
  await assertStatus(await removeAsVisitor(articlePath), 403);
  const archived = await blogModuleArticleApi.delete({ id: article.id, cascade: true, options: guestOptions });
  assert.equal(archived.id, article.id);
  assert(archived.deletedAt);
  await assertStatus(await request(articlePath, "GET"), 404);
  const articleTrash = "/api/blog/articles/trash/" + article.id;
  await assertStatus(await readAsVisitor(articleTrash), 403);
  assert.equal((await assertStatus(await request(articleTrash, "GET"), 200)).id, article.id);
  assert.equal((await permission.findById({ id: cascadeArticle.id })).id, cascadeArticle.id);
  await blogModuleArticleApi.destroy({ id: article.id, deletedAt: archived.deletedAt, confirm: true, options });
  assert(!await permission.findById({ id: cascadeArticle.id }));
  assert(!await permission.findById({ id: cascadeArticle.id, params: { deleted: "only" } }));
  assert.equal((await permission.findById({ id: privateDelete.id })).id, privateDelete.id);

  const currency = await record(billing.currency, { slug: marker + "-currency", title: marker, symbol: "T", minorUnitDigits: 2 });
  const wallet = await record(billing.wallet, {variant: marker});
  const correctedWallet = await record(billing.wallet, {variant: marker});
  await billing.wallet.updateCurrencyPolicy(wallet.id, [currency.id]);
  await billing.wallet.updateCurrencyPolicy(correctedWallet.id, [currency.id]);
  const receipt = await billing.transaction.creditExternal({
    walletId: wallet.id, currencyId: currency.id, amount: "5.00", operationKey: marker, purpose: "test-deposit",
  });
  assert.equal(receipt.state, "posted");
  defer(async () => {
    await removeFixtureWalletPayments(getDrizzle({}), [receipt.id], [currency.id]);
    await purgeFixture(billing.transaction.repository, receipt.id);
    for (const id of [wallet.id, correctedWallet.id]) {
      for (const balance of await billing.walletsToCurrencies.find({ params: filter("walletId", id) })) {
        await purgeFixture(billing.walletsToCurrencies.repository, balance.id);
      }
    }
  });
  const path = "/api/billing/transactions-to-wallets";
  const [original] = await walletLinks.find({ params: filter("transactionId", receipt.id), options });
  assert.equal(original.walletId, wallet.id);
  const detail = path + "/" + original.id;
  const metadata = await assertStatus(await request(path + "?filters[and][0][column]=transactionId&filters[and][0][method]=eq&filters[and][0][value]=" + receipt.id, "GET"), 200);
  assert(metadata.some((row) => row.id === original.id && !row.walletId));
  await subject.protectedContent.issueRecordPermissions([detail]);
  defer(() => subject.protectedContent.removeRecordPermissions([detail]));
  await assertStatus(await request(detail, "GET"), 200);
  assert.equal((await assertStatus(await request(detail, "GET", undefined, {}), 200)).id, original.id);
  await subject.protectedContent.removeRecordPermissions([detail]);
  assert.equal((await request(detail, "GET", undefined, {})).status, 403);
  assert.equal((await request(detail, "PATCH", { walletId: correctedWallet.id }, guestOptions.headers)).status, 403);
  assert.equal((await request(path, "POST", { transactionId: receipt.id, walletId: correctedWallet.id }, {})).status, 403);
  const publicLink = await walletLinks.create({ data:{transactionId:receipt.id,walletId:correctedWallet.id,variant:"public-test"}, params:{publicRead:true}, options });
  defer(() => purgeFixture(billing.transactionsToWallets.repository, publicLink.id));
  const permissionTarget = {route:path,id:publicLink.id};
  assert.equal((await request(path + "/" + publicLink.id, "GET", undefined, {})).status,403);
  await assert.rejects(subjects.createPublicReadPermission({data:permissionTarget,options:guestOptions}));
  assert.equal((await request(path + "/" + publicLink.id, "GET", undefined, {})).status,403);
  const granted = await app.request("/api/rbac/subjects/permissions", {
    method: "POST",
    headers: {...options.headers, "Content-Type":"application/json"},
    body: JSON.stringify({data:permissionTarget}),
  });
  assert.equal((await assertStatus(granted,200)).id, publicLink.id);
  await subjects.createPublicReadPermission({data:permissionTarget,options});
  assert.equal((await assertStatus(await request(path + "/" + publicLink.id, "GET", undefined, {}), 200)).id, publicLink.id);
  await walletLinks.delete({ id:publicLink.id, options });
  await assert.rejects(subjects.createPublicReadPermission({data:permissionTarget,options}));
  await assert.rejects(subjects.createPublicReadPermission({data:{...permissionTarget,route:path+"/count"},options}));

  const created = await walletLinks.create({ data: { transactionId: receipt.id, walletId: correctedWallet.id, variant: "admin-test" }, options });
  defer(async () => {
    await purgeFixture(billing.transactionsToWallets.repository, created.id);
  });
  const rows = await walletLinks.find({ params: filter("transactionId", receipt.id), options });
  assert.equal(rows.length, 2);
  assert.equal(await walletLinks.count({ params: filter("transactionId", receipt.id), options }), 2);
  assert.equal((await walletLinks.update({ id: original.id, data: { walletId: correctedWallet.id }, options })).walletId, correctedWallet.id);
  assert.equal((await walletLinks.findById({ id: original.id, options })).walletId, correctedWallet.id);
  await walletLinks.update({ id: original.id, data: { walletId: wallet.id }, options });
  await walletLinks.delete({ id: created.id, options });
  assert.equal((await request(path + "/" + created.id, "GET")).status, 404);
  assert.equal((await walletLinks.findById({ id: original.id, options })).walletId, wallet.id);
  const walletPath = "/api/billing/wallets/" + wallet.id;
  const populatePath = "/api/billing/wallets/populate/" + wallet.id;
  const statementPath = "/api/billing/wallets/statement/" + wallet.id;
  const walletDetail = await assertStatus(await request(populatePath, "GET"), 200);
  const walletStatement = await assertStatus(await request(statementPath, "GET"), 200);
  assert.equal((await request("/api/billing/wallets/populate/" + randomUUID(),"GET")).status,404);
  assert.equal((await request("/api/billing/wallets/statement/" + randomUUID(),"GET")).status,404);
  assert.equal((await request(walletPath,"GET",undefined,{})).status,403);
  assert.equal((await request(populatePath,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await request(statementPath,"GET",undefined,guestOptions.headers)).status,403);
  const walletGrant = await record(permission,{type:"HTTP",method:"GET",path:walletPath});
  const ordinaryWallet = await assertStatus(await request(walletPath,"GET",undefined,{}),200);
  assert.equal(ordinaryWallet.id,wallet.id);
  assert.equal("currencyMode" in ordinaryWallet, false);
  assert.equal("allowedCurrencyIds" in ordinaryWallet, false);
  assert(!("transactions" in ordinaryWallet));
  const { walletsToCurrencies: populatedBalances, currencies: populatedCurrencies, transactions: populatedTransactions, nextCursor, ...populatedWallet } = walletDetail;
  assert.deepEqual(populatedWallet, ordinaryWallet);
  assert.equal(nextCursor,null);
  assert.equal(populatedBalances.length,1);
  assert.deepEqual(populatedBalances[0],await assertStatus(await request("/api/billing/wallets-to-currencies/"+populatedBalances[0].id,"GET"),200));
  assert.deepEqual(populatedCurrencies,[await assertStatus(await request("/api/billing/currencies/"+currency.id,"GET"),200)]);
  assert.deepEqual(populatedTransactions,[await assertStatus(await request("/api/billing/transactions/populate/"+receipt.id,"GET"),200)]);
  assert(!("balances" in walletDetail));
  assert(!("operations" in walletDetail));
  assert.equal(walletStatement.wallet.id,wallet.id);
  assert.deepEqual(walletStatement.balances,[{ currencyId:currency.id,total:"5",held:"0",available:"5" }]);
  assert(walletStatement.operations.some((operation) => operation.id === receipt.id));
  assert.equal((await assertStatus(await request(walletPath,"GET",undefined,guestOptions.headers),200)).id,wallet.id);
  assert.equal((await request("/api/billing/wallets/" + correctedWallet.id,"GET",undefined,{})).status,403);
  assert.equal((await request(populatePath,"GET",undefined,{})).status,403);
  assert.equal((await request(populatePath,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await request(statementPath,"GET",undefined,{})).status,403);
  assert.equal((await request(statementPath,"GET",undefined,guestOptions.headers)).status,403);

  const walletReaderRole = await record(rbac.role,{slug:marker+"-wallet-reader",title:marker+"-wallet-reader"});
  const rolePopulateGrant = await record(permission,{type:"HTTP",method:"GET",path:populatePath});
  const walletReaderGrant = await record(rolesToPermissions,{roleId:walletReaderRole.id,permissionId:rolePopulateGrant.id});
  assert.equal((await request(populatePath,"GET",undefined,{})).status,403);
  assert.equal((await request(populatePath,"GET",undefined,guestOptions.headers)).status,403);
  const walletReaderMembership = await record(rbac.subjectsToRoles,{subjectId:visitor.id,roleId:walletReaderRole.id});
  assert.deepEqual(await assertStatus(await request(populatePath,"GET",undefined,guestOptions.headers),200),walletDetail);
  assert.equal((await request("/api/billing/wallets/populate/" + correctedWallet.id,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await request(populatePath,"GET",undefined,{})).status,403);
  assert.equal((await request(statementPath,"GET",undefined,guestOptions.headers)).status,403);
  const roleStatementGrant = await record(permission,{type:"HTTP",method:"GET",path:statementPath});
  await record(rolesToPermissions,{roleId:walletReaderRole.id,permissionId:roleStatementGrant.id});
  assert.deepEqual(await assertStatus(await request(statementPath,"GET",undefined,guestOptions.headers),200),walletStatement);
  assert.equal((await request("/api/billing/wallets/statement/" + correctedWallet.id,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await request(statementPath,"GET",undefined,{})).status,403);
  await permission.delete({id:rolePopulateGrant.id});
  assert.equal((await rolesToPermissions.findById({id:walletReaderGrant.id})).deletedAt,null);
  assert.equal((await request(populatePath,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await request(statementPath,"GET",undefined,guestOptions.headers)).status,200);
  await permission.delete({id:roleStatementGrant.id});
  assert.equal((await request(statementPath,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await assertStatus(await request(walletPath,"GET",undefined,guestOptions.headers),200)).id,wallet.id);
  await rbac.subjectsToRoles.delete({id:walletReaderMembership.id});
  await permission.delete({id:walletGrant.id});
  assert.equal((await request(walletPath,"GET",undefined,{})).status,403);
  assert.equal((await request(walletPath,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal(walletDetail.id, wallet.id);
  const receiptPath = "/api/billing/transactions/receipts/" + receipt.id;
  const transactionReceipt = await assertStatus(await request(receiptPath, "GET"), 200);
  assert.equal(transactionReceipt.id, receipt.id);
  assert.equal((await request(receiptPath,"GET",undefined,guestOptions.headers)).status,403);
  const receiptGrant = await record(permission,{type:"HTTP",method:"GET",path:receiptPath});
  assert.equal((await assertStatus(await request(receiptPath,"GET",undefined,{}),200)).id,receipt.id);
  await permission.delete({id:receiptGrant.id});
  assert.equal((await request(receiptPath,"GET",undefined,{})).status,403);

  const subjectTransactions = rbac.subjectsToBillingModuleTransactions;
  const subjectTransaction = await record(subjectTransactions,{subjectId:administrator.id,transactionId:receipt.id,variant:"account",operationKey:marker+"-private-key",workFunding:{payer:"store-owner"}});
  const subjectTransactionPath = "/api/rbac/subjects-to-billing-module-transactions";
  const subjectTransactionDetail = subjectTransactionPath + "/" + subjectTransaction.id;
  const participantPath = subjectTransactionPath + "/participants";
  const participantQuery = "?filters[and][0][column]=subjectId&filters[and][0][method]=eq&filters[and][0][value]=" + administrator.id + "&limit=1&offset=0&orderBy[and][0][column]=createdAt&orderBy[and][0][method]=desc";
  const publicTransaction = await assertStatus(await request(subjectTransactionDetail,"GET"),200);
  assert.deepEqual(publicTransaction,JSON.parse(JSON.stringify(subjectTransaction)));
  assert(!("providerWork" in publicTransaction));
  assert(!("workFunding" in publicTransaction));
  assert(!("operationKey" in publicTransaction));
  assert(!("senderId" in publicTransaction));
  const participant = {...publicTransaction,storeId:null,senderId:null,recipientId:null,advanceRecipientId:null};
  assert.deepEqual(await assertStatus(await request(participantPath+participantQuery,"GET"),200),[participant]);
  assert.equal((await request(participantPath+participantQuery,"GET",undefined,guestOptions.headers)).status,403);
  const participantRoleGrant = await record(permission,{type:"HTTP",method:"GET",path:participantPath});
  await record(rolesToPermissions,{roleId:walletReaderRole.id,permissionId:participantRoleGrant.id});
  await record(rbac.subjectsToRoles,{subjectId:visitor.id,roleId:walletReaderRole.id});
  assert.deepEqual(await assertStatus(await request(participantPath+participantQuery,"GET",undefined,guestOptions.headers),200),[]);
  const associationGrant = await record(permission,{type:"HTTP",method:"GET",path:subjectTransactionDetail});
  await record(rolesToPermissions,{roleId:walletReaderRole.id,permissionId:associationGrant.id});
  assert.deepEqual(await assertStatus(await request(participantPath+participantQuery,"GET",undefined,guestOptions.headers),200),[participant]);
  await permission.delete({id:participantRoleGrant.id});
  assert.equal((await request(participantPath+participantQuery,"GET",undefined,guestOptions.headers)).status,403);
  assert.equal((await assertStatus(await request(subjectTransactionDetail,"GET",undefined,guestOptions.headers),200)).id,subjectTransaction.id);
  await permission.delete({id:associationGrant.id});

  const stagePath = "/api/crm/stages";
  const stage = await stages.create({ data: { key: marker + "-draft", name: "Draft", configuration: { actions: [] } }, options });
  defer(() => purgeFixture(crm.stage.repository, stage.id));
  const stageDetail = stagePath + "/" + stage.id;
  const missingDetail = await subject.protectedContent.grants([stageDetail], ["GET"]);
  assert.equal(missingDetail.permissions.length, 0);
  assert.equal((await request(stageDetail, "GET", undefined, {})).status, 403);
  assert.equal((await stages.findById({ id: stage.id, options })).name, "Draft");
  const templateStage = await stages.create({data:{key:marker+"-template",name:"Draft",configuration:{actions:[]}},options});
  defer(() => purgeFixture(crm.stage.repository, templateStage.id));

  // Use the real Stage RESTController on a process-local route. A temporary
  // collection grant must never publish this installation's live Stage list.
  const isolatedAssembly = createAppAssembly();
  const { app: stageResource, service: isolatedStage } = await bootstrapStage(isolatedAssembly);
  configureSubjectRecordAccess(isolatedAssembly);
  const isolatedPath = "/api/acl-fixture/stages-" + randomUUID();
  registerRecordRoute(isolatedPath, isolatedStage.repository.configuration.repository);
  const isolatedApp = new Hono();
  const exceptions = new ExceptionFilter();
  isolatedApp.onError(exceptions.catch.bind(exceptions));
  isolatedApp.use(new IsAuthorizedMiddleware({ dispatchAuthorizationRequest: apiModules.rbac.dispatchAuthorizationRequest }).init());
  isolatedApp.route(isolatedPath, stageResource.hono);
  const isolatedList = isolatedPath + "?filters[and][0][column]=id&filters[and][0][method]=eq&filters[and][0][value]=" + stage.id;
  const isolatedDetail = isolatedPath + "/" + stage.id;
  const rollbackCollection = new Error("Rollback isolated collection Permission");
  await assert.rejects(withConsistencyTransaction(getDrizzle({}), async () => {
    assert.equal((await isolatedApp.request(isolatedList)).status,403);
    assert.equal((await isolatedApp.request(isolatedPath + "/count")).status,403);
    const rootMetadata = await assertStatus(await isolatedApp.request(isolatedList, {headers:options.headers}),200);
    assert.equal(rootMetadata[0].id,stage.id);
    assert.equal(rootMetadata[0].name,undefined);
    await permission.create({data:{type:"HTTP",method:"GET",path:isolatedPath}});
    const publicMetadata = await assertStatus(await isolatedApp.request(isolatedList),200);
    assert.equal(publicMetadata.length,1);
    assert.equal(publicMetadata[0].id,stage.id);
    for (const field of ["name","key","configuration"]) assert(!(field in publicMetadata[0]), "Metadata disclosed " + field);
    assert.equal((await isolatedApp.request(isolatedDetail)).status,403);

    // A public template opens both fixtures. An exact role-bound grant then
    // overrides that template for its own record, including hidden-field
    // filters and sorting on the collection.
    await permission.create({data:{type:"HTTP",method:"GET",path:isolatedPath+"/[fixture.id]"}});
    const otherDetail = isolatedPath + "/" + templateStage.id;
    for (const [detail,id] of [[isolatedDetail,stage.id],[otherDetail,templateStage.id]]) {
      assert.equal((await assertStatus(await isolatedApp.request(detail),200)).id,id);
    }
    const fixtureList = isolatedPath + "?filters[and][0][column]=id&filters[and][0][method]=inArray&filters[and][0][value][0]="+stage.id+"&filters[and][0][value][1]="+templateStage.id;
    const filteredList = fixtureList + "&filters[and][1][column]=name&filters[and][1][method]=eq&filters[and][1][value]=Draft";
    const sortedList = fixtureList + "&orderBy[and][0][column]=name&orderBy[and][0][method]=asc";
    const ids = async (path,headers={}) => (await assertStatus(await isolatedApp.request(path,{headers}),200)).map(row=>row.id).sort();
    const both = [stage.id,templateStage.id].sort();
    assert.deepEqual(await ids(filteredList),both);
    assert.deepEqual(await ids(sortedList),both);
    const closed = await permission.create({data:{type:"HTTP",method:"GET",path:isolatedDetail}});
    await rolesToPermissions.create({data:{roleId:rootRole.id,permissionId:closed.id}});
    assert.equal((await isolatedApp.request(isolatedDetail)).status,403);
    assert.equal((await assertStatus(await isolatedApp.request(otherDetail),200)).id,templateStage.id);
    assert.deepEqual(await ids(fixtureList),both,"Collection metadata remains available");
    for (const path of [filteredList,sortedList]) {
      assert.deepEqual(await ids(path),[templateStage.id]);
      assert.deepEqual(await ids(path,options.headers),both);
    }
    throw rollbackCollection;
  }), (error) => error === rollbackCollection);
  assert.equal((await subject.protectedContent.grants([isolatedPath],["GET"])).permissions.length,0);

  // Both a real record controller and an additional method read through the
  // same Stage Service. Their unique process-local URLs can be granted and
  // revoked without altering permissions for any existing installation URL.
  const cacheOrigin = "http://authorization-" + randomUUID() + ".test";
  const cachePrefix = marker + ":authorization:";
  const kv = new KVProvider({type:"redis"});
  await kv.connect();
  defer(() => kv.delByPrefix({prefix:cachePrefix}));
  defer(() => getPostgresClient().unsafe("DELETE FROM sps_consistency.query WHERE identity LIKE $1", [cacheOrigin + "/%"]));
  const runtime = createConsistencyRuntime({
    cache: {
      get: (props) => kv.get({...props, prefix:cachePrefix + props.prefix}),
      set: (props) => kv.set({...props, prefix:cachePrefix + props.prefix}),
      delByPrefix: (props) => kv.delByPrefix({...props, prefix:cachePrefix + props.prefix}),
    },
    verifyAuthorization: async (value) => {
      if (value) await apiModules.rbac.resolveSubjectId(value);
    },
  });
  let dispatches = 0;
  const cachedApp = new Hono();
  cachedApp.onError(exceptions.catch.bind(exceptions));
  cachedApp.use(runtime.middleware());
  cachedApp.use(new IsAuthorizedMiddleware({
    dispatchAuthorizationRequest: (url, init) => {
      dispatches++;
      return apiModules.rbac.dispatchAuthorizationRequest(url, init);
    },
  }).init());
  cachedApp.use(runtime.cache());
  cachedApp.get(isolatedPath + "/summary/:uuid", async (c) => {
    const row = await isolatedStage.findById({id:c.req.param("uuid")});
    return c.json({data:{id:row.id, name:row.name}});
  });
  cachedApp.route(isolatedPath, stageResource.hono);
  cachedApp.route("/api/rbac", apiModules.rbac.hono);
  const cachedRequest = (path, headers = {}) => cachedApp.request(cacheOrigin + path, {headers});
  const cachedReader = await record(rbac.role, {slug:marker+"-cached-reader", title:marker+"-cached-reader"});
  for (const target of [isolatedDetail, isolatedPath + "/summary/" + stage.id]) {
    assert.equal((await cachedRequest(target)).status,403,target);
    assert.equal((await cachedRequest(target,guestOptions.headers)).status,403,target);
    assert.equal((await assertStatus(await cachedRequest(target,options.headers),200)).id,stage.id);

    const grant = await record(permission, {type:"HTTP", method:"GET", path:target});
    const first = await cachedRequest(target);
    assert.equal((await assertStatus(first,200)).id,stage.id);
    const encoded = first.headers.get("x-sps-consistency");
    assert(encoded,"Expected Consistency metadata for " + target);
    const metadata = JSON.parse(Buffer.from(encoded,"base64url").toString());
    const tracked = await runtime.store.readDependencies(metadata.ref);
    assert(tracked && Object.keys(tracked.dependencies).length,"Expected tracked dependencies for " + target);
    const warm = await cachedRequest(target);
    assert.equal((await assertStatus(warm,200)).id,stage.id);
    assert.equal(warm.headers.get("X-SPS-Cache"),"hit","Expected a warmed Consistency cache for " + target);

    // Calling the authorization endpoint directly through the global middleware
    // must succeed without dispatching a second authorization request.
    const before = dispatches;
    const decision = await subjects.authenticationIsAuthorized({
      request: (url,init) => cachedApp.request(new Request(cacheOrigin + url.pathname + url.search,init)),
      params: {permission:{route:target,method:"GET",type:"HTTP"}},
      options: {headers:{"Cache-Control":"no-store"}},
    });
    assert.deepEqual(decision,{ok:true,public:true});
    assert.equal(dispatches,before);

    const binding = await record(rolesToPermissions, {roleId:cachedReader.id,permissionId:grant.id});
    const versions = await runtime.store.versions(Object.keys(tracked.dependencies));
    assert(Object.entries(tracked.dependencies).some(([key,version]) => versions[key] !== version),
      "Binding a role must change tracked authorization dependencies for " + target);
    const denied = await cachedRequest(target);
    assert.equal(denied.status,403,target);
    assert.equal(denied.headers.get("X-SPS-Cache"),null);
    assert.equal((await cachedRequest(target,guestOptions.headers)).status,403,target);
    const membership = await record(rbac.subjectsToRoles,{subjectId:visitor.id,roleId:cachedReader.id});
    for (let attempt=0;attempt<2;attempt++) {
      assert.equal((await assertStatus(await cachedRequest(target,guestOptions.headers),200)).id,stage.id);
    }
    await rbac.subjectsToRoles.delete({id:membership.id});
    assert.equal((await cachedRequest(target,guestOptions.headers)).status,403,target);
    await permission.delete({id:grant.id});
    assert.equal((await rolesToPermissions.findById({id:binding.id})).deletedAt,null);
    assert.equal((await cachedRequest(target)).status,403,target);
    assert.equal((await assertStatus(await cachedRequest(target,options.headers),200)).id,stage.id);
  }

  await record(permission, {type:"HTTP",method:"GET",path:stageDetail});
  assert.equal((await assertStatus(await request(stageDetail, "GET", undefined, {}), 200)).name, "Draft");
  const readerRole=await record(rbac.role,{slug:marker+"-stage-reader",title:marker+"-stage-reader"});
  await subject.protectedContent.setRole(stageDetail,["GET"],readerRole.id,true);
  assert.equal((await request(stageDetail,"GET",undefined,{})).status,403);
  assert.equal((await request(stageDetail,"GET",undefined,guestOptions.headers)).status,403);
  const assignment=await record(rbac.subjectsToRoles,{subjectId:visitor.id,roleId:readerRole.id});
  assert.equal((await assertStatus(await request(stageDetail,"GET",undefined,guestOptions.headers),200)).name,"Draft");
  await rbac.subjectsToRoles.delete({id:assignment.id});
  assert.equal((await request(stageDetail,"GET",undefined,guestOptions.headers)).status,403);
  await subject.protectedContent.setRole(stageDetail,["GET"],readerRole.id,false);
  assert.equal((await request(stageDetail,"GET",undefined,{})).status,403);
  await stages.bulkUpdate({data:[{id: stage.id, data: {name: "Reviewed"}}], options});
  assert.equal((await stages.findById({ id: stage.id, options })).name, "Reviewed");
  await stages.delete({ id: stage.id, options });
  assert.equal((await request("/api/crm/stages/" + stage.id, "GET")).status, 404);
  await subject.update({id:visitor.id,data:{tokensValidAfter:new Date(Date.now()+1000)}});
  assert.equal((await request(mePath,"GET",undefined,guestOptions.headers)).status,401);

  const firstStage = await stages.create({ data: { key: marker + "-first", name: "First", configuration: { actions: [] } }, options });
  defer(() => purgeFixture(crm.stage.repository, firstStage.id));
  const funnel = await funnels.create({ data: {
    name: marker + "-funnel", kind: "consultation", bindings: { formIds: [] },
    definition: { initialStageId: marker + "-first" },
  }, options });
  defer(() => purgeFixture(crm.funnel.repository, funnel.id));
  assert.deepEqual((await funnels.findById({id: funnel.id, options})).definition, { initialStageId: marker + "-first" });
  const retryFunnel = await funnels.findOrCreate({ data: {
    name: " " + marker + "-funnel ", kind: "consultation", bindings: { formIds: [] },
    definition: { initialStageId: marker + "-first" },
  }, options });
  defer(() => purgeFixture(crm.funnel.repository, retryFunnel.id));
  assert.equal(retryFunnel.id, funnel.id);
  assert.equal((await crm.funnel.findByIdConfiguration({id: funnel.id})).definition.stages.length, 0);
  const firstLink = await funnelStages.create({ data: { funnelId: funnel.id, stageId: firstStage.id, position: 0 }, options });
  defer(() => purgeFixture(crm.funnelsToStages.repository, firstLink.id));
  assert.equal((await crm.funnel.findByIdConfiguration({id: funnel.id})).definition.stages[0].id, firstStage.key);
  const secondStage = await stages.create({ data: { key: marker + "-second", name: "Second", configuration: { actions: [] } }, options });
  defer(() => purgeFixture(crm.stage.repository, secondStage.id));
  const association = await funnelStages.create({ data: { funnelId: funnel.id, stageId: secondStage.id, position: 1 }, options });
  defer(() => purgeFixture(crm.funnelsToStages.repository, association.id));
  assert.equal((await crm.funnel.findByIdConfiguration({id: funnel.id})).definition.stages.length, 2);
  await funnelStages.update({ id: association.id, data: { position: 2 }, options });
  assert.equal((await funnelStages.findById({ id: association.id, options })).position, 2);
  await funnelStages.delete({id: association.id, options});
  assert.equal((await crm.funnel.findByIdConfiguration({id: funnel.id})).definition.stages.length, 1);
  await funnels.update({ id: funnel.id, data: { name: marker + "-corrected" }, options });
  assert.equal((await funnels.findById({id: funnel.id, options})).name, marker + "-corrected");
  assert.deepEqual((await funnels.findById({id: funnel.id, options})).definition, { initialStageId: marker + "-first" });
  await funnels.delete({ id: funnel.id, options });
  assert.equal((await crm.funnelsToStages.findById({id:firstLink.id})).deletedAt,null);
  await assert.rejects(() => crm.stage.delete({ id: firstStage.id }), /stage belongs to a funnel/);
  const hiddenFunnel = await crm.funnel.findById({ id: funnel.id, params: { deleted: "only" } });
  assert(hiddenFunnel?.deletedAt);
  await crm.funnel.restore({ id: funnel.id, deletedAt: new Date(hiddenFunnel.deletedAt).toISOString() });
  const restoredFunnel = await crm.funnel.findByIdConfiguration({id: funnel.id});
  assert.deepEqual(restoredFunnel.definition.stages.map((entry) => entry.id), [firstStage.key]);

  const task = await tasks.create({data:{openingKey:marker, openingDigest:randomUUID(), status:"closed", stageId:"fixture"}, options});
  defer(() => purgeFixture(taskRecords.repository, task.id));
  const otherTask = await tasks.create({data:{openingKey:marker+"-other", openingDigest:randomUUID(), status:"closed", stageId:"fixture"}, options});
  defer(() => purgeFixture(taskRecords.repository, otherTask.id));
  const rawTask = await tasks.findById({id: task.id, options});
  assert.equal(rawTask.stageId,"fixture");
  for (const field of ["funnelId","customerId","publicationId","storeId","orderIds"]) assert(!(field in rawTask));
  await tasks.update({id: task.id, data:{stageId:"corrected"}, options});
  assert.equal((await tasks.findById({id: task.id, options})).stageId,"corrected");
  const event = await tasksToStages.create({data:{taskId:task.id, stageId:firstStage.id, status:"closed", revision:1, assignmentRevision:0, kind:"opened", operationKey:marker, operationDigest:randomUUID(), externalCause:marker, detail:{}},options});
  defer(() => purgeFixture(crm.tasksToStages.repository, event.id));
  const editedEvent = await tasksToStages.update({id:event.id,data:{taskId:otherTask.id,stageId:secondStage.id},options});
  assert.equal(editedEvent.taskId,otherTask.id);
  assert.equal(editedEvent.stageId,secondStage.id);
  const savedEvent = await tasksToStages.findById({id:event.id,options});
  assert.equal(savedEvent.taskId,otherTask.id);
  assert.equal(savedEvent.stageId,secondStage.id);
  assert.equal(savedEvent.externalCause,marker);
  assert(!("causeId" in savedEvent));
  assert.deepEqual(savedEvent.detail,{});
  await tasksToStages.delete({id:event.id,options});
  await tasks.delete({id:task.id, options});
  await tasks.delete({id:otherTask.id, options});

  const [step] = await steps.bulkCreate({data:[{data:{slug: marker + "-step", adminTitle:"Admin batch"}}], options});
  defer(() => purgeFixture(crm.step.repository, step.id));
  assert.equal((await steps.findById({id:step.id, options})).adminTitle,"Admin batch");
  const stepMetadata = await steps.find({ metadataOnly:true, params:filter("id",step.id), options });
  assert.equal(stepMetadata[0].slug,marker+"-step");
  assert.equal(stepMetadata[0].adminTitle,undefined);
  const source = await sources.create({ data: { title: "Admin source", slug: marker + "-source", content: "initial" }, options });
  defer(() => purgeFixture(knowledge.source.repository, source.id));
  const updated = await sources.update({ id: source.id, data: { content: "corrected" }, options });
  assert.notEqual(updated.contentHash, source.contentHash);
  assert.equal((await sources.findById({ id: source.id, options })).content, "corrected");
  const chunk = await chunks.create({data:{slug:marker + "-chunk", text:"Fixture", chunkIndex:0, contentHash:"fixture", embedding:Array(768).fill(0.01)}, options});
  defer(() => purgeFixture(knowledge.chunk.repository, chunk.id));
  await chunks.update({id:chunk.id, data:{text:"Updated fixture"}, options});
  assert.equal((await chunks.findById({id:chunk.id, options})).text, "Updated fixture");
  await chunks.delete({id:chunk.id, options});

  const storage = subject.modules.fileStorage.file;
  defer(async () => {
    const pg = getPostgresClient();
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await pg.begin(async (tx) => {
          const fixtureMessages = await tx.unsafe(
            "SELECT DISTINCT m.id, m.payload FROM sps_bt_message m " +
            "JOIN sps_bt_cs_to_ms_34z l ON l.me_id=m.id JOIN sps_bt_channel c ON c.id=l.cl_id " +
            "WHERE m.expires_at IS NULL AND c.slug IN ('file-storage-object-cleanup','file-storage-keyed-uploads') AND m.payload LIKE $1",
            ["%"+FILE_STORAGE_FOLDER+"%"],
          );
          const ids = fixtureMessages.filter((message) => {
            const payload = JSON.parse(message.payload);
            return payload.storage === JSON.stringify(["local", FILE_STORAGE_FOLDER, null]);
          }).map(({id}) => id);
          if (ids.length) {
            await tx.unsafe("DELETE FROM sps_bt_message WHERE id=ANY($1::uuid[])",[ids]);
            const [remaining] = await tx.unsafe("SELECT COUNT(*)::int AS count FROM sps_bt_message WHERE id=ANY($1::uuid[])",[ids]);
            assert.equal(remaining.count,0,"Fixture upload messages remain");
          }
        });
        return;
      } catch (error) {
        if (error?.code !== "40P01" || attempt === maxAttempts) {
          throw error;
        }
        await delay(50 * attempt);
      }
    }
  });
  const upload = (text) => new File([text], "fixture.txt", {type:"text/plain"});
  const removeFile = async (file) => {
    if (await storage.findById({id:file.id})) await storage.delete({id:file.id});
    const hidden = await storage.findById({id:file.id, params:{deleted:"only"}});
    if (hidden) await storage.destroy({id:file.id,deletedAt:new Date(hidden.deletedAt).toISOString(),confirm:true});
  };
  const rememberFile = (file) => defer(() => removeFile(file));
  const fileSlug = marker + "-file";
  const [file, repeated] = await Promise.all([
    files.findOrCreate({data:{ slug:fileSlug, file:upload("first bytes") }, options}),
    files.findOrCreate({data:{ slug:fileSlug, file:upload("first bytes") }, options}),
  ]);
  rememberFile(file);
  assert.equal(repeated.id,file.id);
  assert.equal((await files.findOrCreate({data:{slug:file.slug}, options})).id, file.id);
  const saved = await files.bulkCreate({data:[
    {data:{slug:marker + "-batch-one", file:upload("batch one")}},
    {data:{slug:marker + "-batch-two", file:upload("batch two")}},
  ], options});
  saved.forEach(rememberFile);
  assert.equal(saved.length,2);
  await files.bulkUpdate({data:[
    {id:saved[0].id,data:{adminTitle:"Batch title"}},
    {id:saved[1].id,data:{file:upload("replaced bytes")}},
  ], options});
  assert.equal((await files.findById({id:saved[0].id, options})).adminTitle,"Batch title");
  const replaced = await files.findById({id:saved[1].id, options});
  assert.equal(String(await storage.readBytes(replaced)),"replaced bytes");
  const failedSlug = marker + "-failed";
  await assert.rejects(files.bulkCreate({data:[
    {data:{slug:failedSlug, file:upload("rolled back batch record")}},
    {data:{slug:saved[0].slug, file:upload("duplicate slug")}},
  ], options}));
  assert.equal((await storage.find({params: filter("slug", failedSlug)})).length, 0);
  assert.equal((await files.findById({id:saved[0].id, options})).adminTitle,"Batch title");
  const activeLocations = (await storage.find({params:{filters:{and:[{column:"file", method:"like", value:FILE_STORAGE_FOLDER}]}}})).map(({file}) => file.split("/").at(-1)).sort();
  for (let attempt=0; attempt<100; attempt++) {
    const stored = (await readdir("public/"+FILE_STORAGE_FOLDER)).sort();
    if (JSON.stringify(stored) === JSON.stringify(activeLocations)) break;
    await delay(50);
  }
  assert.deepEqual((await readdir("public/"+FILE_STORAGE_FOLDER)).sort(),activeLocations,"Failed bulk upload left bytes behind");
  await assert.rejects(files.bulkUpdate({data:[
    {id:saved[0].id,data:{adminTitle:"Recoverable update"}},
    {id:randomUUID(),data:{adminTitle:"Missing record"}},
  ],options}), (error) => String(error.message).includes(saved[0].id));
  assert.equal((await files.findById({id:saved[0].id, options})).adminTitle,"Recoverable update");
  await files.delete({id:file.id, options});
  await removeFile(file);
  const recreated = await files.findOrCreate({data:{slug:fileSlug,file:upload("new bytes")},options});
  rememberFile(recreated);
  assert.notEqual(recreated.id,file.id);
  assert.equal(String(await storage.readBytes(recreated)),"new bytes");
} finally {
  const failures = [];
  for (const action of cleanup.reverse()) {
    try { await action(); } catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "Admin fixture cleanup failed");
}
process.exit(0);
`;
  const storageFolder = "admin-crud-fixture-" + randomUUID();
  const workspace = resolve(__dirname, "../../../..");
  const result = spawnSync(
    "bun",
    [
      "--env-file=apps/api/.env",
      "--tsconfig-override",
      "tsconfig.base.json",
      "--eval",
      script,
    ],
    {
      cwd: workspace,
      encoding: "utf8",
      timeout: 300000,
      env: {
        ...process.env,
        API_SERVICE_URL: "http://admin-crud.integration.test",
        RBAC_RATE_LIMIT_ENABLED: "false",
        FILE_STORAGE_PROVIDER: "local",
        FILE_STORAGE_FOLDER: storageFolder,
        SPS_ADMIN_CRUD_FIXTURE: storageFolder,
        BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
        BUG_SERVICE_TELEGRAM_CHAT_ID: "",
      },
    },
  );
  rmSync(resolve(workspace, "public", storageFolder), {
    recursive: true,
    force: true,
  });
  if (result.error) {
    throw new Error(
      storageFolder +
        " " +
        result.error.message +
        "\n" +
        (result.stderr ?? "") +
        "\n" +
        (result.stdout ?? ""),
    );
  }
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || String(result.signal));
  }
}, 305000);
