import { expect } from "bun:test";
import { visit } from "../authentication/session.mjs";
import { frameworkEmployeeScenario } from "../store-employee/scenario.mjs";
import { steps } from "./steps.mjs";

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
    multi: true,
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
  return { ...store, path, revenue, openingBalance: transfer.storeAfter };
}

export async function offerExpert(page, store, { run, key, price }) {
  const { employee, funnel } = frameworkEmployeeScenario;
  await visit(page, store.path + "/settings");
  await steps.createEmployee(page, employee.name);
  await steps.connectEmployeeOpenAI(page, {
    key,
    connectionName: "SPS " + run,
    externalAccount: "OpenAI test",
  });
  await steps.createEmployeePayoutAccount(page);
  await steps.configureEmployeeProfile(page, employee);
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
  await steps.publishServiceTariff(page, product);
  return product;
}
