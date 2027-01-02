/**
 * BDD Scenario: выбор предложения в переписке с агентом.
 * Given владелец магазина с двумя товарами подключил OpenAI и SPS MCP.
 * When он задаёт объём одного предложения и уточняет значение после перезагрузки.
 * Then гость читает обновлённый атрибут, второе предложение не меняется,
 * а агент в новом чате не переносит выбор из предыдущего.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { api as ecommerceModuleAttributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as ecommerceModuleStoresToProductsToAttributesApi } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/server";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { visit } from "../authentication/session.mjs";
import {
  askEmployee,
  newPage,
  openEmployeeStore,
  revokeEmployeeKey,
} from "./merchant.mjs";
import { steps } from "./steps.mjs";

if (process.env.LIVE_EMPLOYEE_CATALOG === "1")
  test("employee.catalog · агент уточняет объём выбранного предложения в той же беседе", async () => {
    const { OPEN_AI_API_KEY: key } = parse(readFileSync("apps/api/.env"));
    if (!key) throw new Error("Provide OPEN_AI_API_KEY in apps/api/.env");
    const run = randomUUID().slice(0, 8);
    const browser = await launchBrowser();
    let servers, owner, employee;
    try {
      servers = await startBrowserServers({ liveMcp: true });
      owner = await newPage(browser, servers);
      const { storeSlug, scope } = await openEmployeeStore(owner, servers, run);
      const name = "Менеджер " + run;
      employee = await steps.createEmployee(owner, name);
      await steps.connectEmployeeOpenAI(owner, {
        key,
        connectionName: "Catalog " + run,
        externalAccount: "OpenAI test",
      });
      await steps.configureEmployeeProfile(owner, {
        name,
        description:
          "Работай с каталогом магазина через SinglePageStartup MCP.",
      });
      const product = await steps.createPhysicalProduct(owner, {
        storeSlug,
        title: "Синяя кружка " + run,
        price: "125,50",
      });
      const other = await steps.createPhysicalProduct(owner, {
        storeSlug,
        title: "Белая кружка " + run,
        price: "130,50",
      });
      const volume = "volume-" + run;
      const values = async () =>
        (
          await rbacModuleSubjectApi.ecommerceModuleCatalogContext(scope)
        ).attributes.filter((attribute) => attribute.key === volume);
      expect(await values()).toHaveLength(0);
      await visit(owner, employee.employeeUrl);
      await askEmployee(
        owner,
        `Установи через MCP для предложения товара «${product.title}» числовой атрибут с ключом ${volume} и типом feature. Объём 350 мл. Сохрани число без единиц измерения. Проверь результат.`,
      );
      const meter = owner.getByRole("meter", { name: "Контекст" });
      await meter.waitFor({ timeout: 30000 });
      const used = Number(await meter.getAttribute("aria-valuenow"));
      expect(used).toBeGreaterThan(0);
      expect(await meter.getAttribute("aria-valuemax")).toBe("1000000");
      await owner.getByRole("button", { name: /^Контекст / }).click();
      await owner.getByText("Последний ответ", { exact: true }).waitFor();
      await owner.keyboard.press("Escape");
      const first = await values();
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({
        owner: { type: "offer", id: product.offerId },
        number: "350",
      });
      console.info("Агент выбрал предложение синей кружки");
      await owner.reload({ waitUntil: "domcontentloaded" });
      await owner
        .getByRole("log", { name: "Сообщения" })
        .getByRole("article")
        .nth(1)
        .waitFor();
      await meter.waitFor();
      expect(Number(await meter.getAttribute("aria-valuenow"))).toBe(used);
      await askEmployee(
        owner,
        "А теперь измени его на 420 и проверь, что сохранилось.",
      );
      const edited = await values();
      expect(edited).toHaveLength(1);
      expect(edited[0]).toMatchObject({
        owner: { type: "offer", id: product.offerId },
        number: "420",
      });
      const options = { credentials: "omit" };
      const links = await ecommerceModuleStoresToProductsToAttributesApi.find({
        options,
        params: {
          filters: {
            and: [
              {
                column: "storesToProductsId",
                method: "inArray",
                value: [product.offerId, other.offerId],
              },
            ],
          },
        },
      });
      expect(
        links
          .filter((link) => link.attributeId === edited[0].id)
          .map((link) => link.storesToProductsId),
      ).toEqual([product.offerId]);
      expect(
        (
          await ecommerceModuleAttributeApi.findById({
            id: edited[0].id,
            options,
          })
        ).number,
      ).toBe("420");
      console.info(
        "Гость прочитал новое значение только у выбранного предложения",
      );
      await steps.openEmployeeInNewChat(owner, name, "Другая беседа " + run);
      const question = await askEmployee(owner, "А теперь измени его на 500.");
      expect(question).toMatch(/уточн|что именно|како[ейю]|\?/i);
      expect(await values()).toEqual(edited);
      console.info("В новой беседе агент запросил уточнение без записи");
    } finally {
      try {
        if (owner && employee) await revokeEmployeeKey(owner, employee);
      } finally {
        await browser.close();
        await servers?.stop();
      }
    }
  }, 1200000);
