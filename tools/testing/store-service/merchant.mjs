import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { newContext } from "../browser-chromium.mjs";
import { creditWorkWallet } from "../store-crm-fixture";
import { button, credentials, visit } from "../authentication/session.mjs";
import { frameworkEmployeeScenario } from "../store-employee/scenario.mjs";
import { steps } from "./steps.mjs";

export function testAccounts() {
  const local = parse(readFileSync(".agents/.env"));
  const email = local.API_RBAC_SUBJECT_IDENTITY_EMAIL;
  const password = local.API_RBAC_SUBJECT_IDENTITY_PASSWORD;
  const provider = parse(
    readFileSync(process.env.SPS_TEST_OPENAI_CONFIG ?? "apps/api/.env"),
  );
  const key = provider.OPEN_AI_API_KEY;
  if (!email || !password || !key)
    throw new Error(
      "Provide the local administrator and a test OpenAI connection before running the live service scenario",
    );
  return { admin: { email, password }, key };
}

export async function newPage(browser, servers) {
  const context = await newContext(browser, servers);
  expect(await context.cookies()).toHaveLength(0);
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  return page;
}

export async function openEmployeeStore(owner, servers, run) {
  const account = credentials();
  const id = await steps.session(owner, false);
  await steps.register(owner, servers, account);
  expect(await steps.session(owner, true)).toBe(id);
  const storeTitle = "Статьи " + run;
  const path = await steps.createStore(owner, storeTitle);
  const storeSlug = path.split("/").at(-1);
  console.info("Тестовый магазин", storeSlug);
  const work = await steps.openStoreCashDesk(owner, {
    storeTitle,
    storeSlug,
    currency: "USD",
    bank: "Демо-банк обложек",
  });
  await steps.assignStoreWorkFunding(owner, work);
  await creditWorkWallet(servers.api, id, storeSlug, work.walletId);
  const before = await steps.readStoreCashDeskBalance(owner, work);
  expect(before).toBe(500000000);
  await visit(owner, path + "/settings");
  const jwt = (await owner.context().cookies()).find(
    ({ name }) => name === "rbac.subject.jwt",
  );
  if (!jwt) throw new Error("Missing registered owner session");
  const scope = {
    id,
    host: servers.api,
    options: { headers: { Authorization: "Bearer " + jwt.value } },
  };
  return { storeTitle, storeSlug, work, before, scope };
}

export async function revokeEmployeeKey(owner, employee) {
  await visit(owner, employee.employeeUrl);
  const revoke = button(owner, "Отозвать ключ");
  await revoke.or(button(owner, "Сохранить ключ")).waitFor();
  if (await revoke.isVisible()) {
    await revoke.click();
    await button(owner, "Подтвердить отзыв").click();
    await button(owner, "Сохранить ключ").waitFor();
  }
}

export async function askEmployee(owner, question, timeout = 240000) {
  const messages = owner
    .getByRole("log", { name: "Сообщения" })
    .getByRole("article");
  const count = await messages.count();
  await steps.sendQuestion(owner, question);
  const answer = messages.nth(count + 1);
  await answer.waitFor({ timeout });
  return answer.innerText();
}

export async function publishPage(page, run, admin) {
  await steps.adminSignIn(page, admin);
  const record = await steps.createHostProductPage(page, {
    slug: "sps-modules-" + run,
    title: "Модули SPS " + run,
  });
  await steps.attachPublicLayout(page, record);
  await steps.attachProductWidget(page, record);
  return record;
}

export async function prepareStore(page, { run, bank, email }) {
  await visit(page, "/ru/ecommerce");
  const storeTitle = "Магазин SPS " + run;
  const path = await steps.createStore(page, storeTitle);
  console.info("Магазин создан", path);
  const store = { storeTitle, storeSlug: path.split("/").at(-1), bank };
  const revenue = await steps.openStoreCashDesk(page, store);
  const work = await steps.openStoreCashDesk(page, {
    ...store,
    currency: "USD",
  });
  await steps.assignStoreWorkFunding(page, work);
  const wallet = await steps.fundPersonalWallet(page, {
    title: "Владелец " + run,
    bank,
    email,
    cents: 50000,
    currencies: ["RUB", "USD"],
  });
  const transfer = await steps.fundStoreCashDesk(page, revenue, wallet, 5000);
  expect(transfer.storeAfter).toBe(5000);
  expect(transfer.sourceAfter).toBe(wallet.after - transfer.debit);
  const exchange = await steps.exchangeRubleToUSD(page, wallet, 30000);
  // USD has eight fractional digits in the demo data. RUB uses kopecks.
  const dollars = 10 ** 8;
  expect(exchange.rubAfter).toBe(15000);
  expect(exchange.usdAfter).toBe(3 * dollars);
  const usd = await steps.fundStoreCashDesk(page, work, wallet, 2.5 * dollars);
  expect(usd.storeAfter).toBe(2.5 * dollars);
  expect(usd.sourceAfter).toBe(0.5 * dollars);
  return {
    ...store,
    path,
    revenue,
    work,
    workBalance: usd.storeAfter,
    openingBalance: transfer.storeAfter,
  };
}

export async function hireEmployee(page, store, { run, key, employee }) {
  await visit(page, store.path + "/settings");
  const record = await steps.createEmployee(page, employee.name);
  await steps.connectEmployeeOpenAI(page, {
    key,
    connectionName: "SPS " + run,
    externalAccount: "OpenAI test",
  });
  expect(await steps.readPayoutAccount(page)).toBeTruthy();
  await steps.configureEmployeeProfile(page, employee);
  return record;
}

export async function offerExpert(page, store, { run, price, employee }) {
  const { funnel } = frameworkEmployeeScenario;
  const workflow = await steps.createIndividualServiceFunnel(page, {
    ...funnel,
    employeeName: employee.name,
  });
  const product = await steps.createService(page, {
    storeSlug: store.storeSlug,
    title: "Эксперт по модулям SPS " + run,
    price,
  });
  await steps.setResultPrice(page, product, 0.75);
  await steps.assignFunnel(page, product, workflow);
  return product;
}
