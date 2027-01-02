/**
 * Given an employee with a project code in an early exchange and a second decision,
 * when the owner lowers the input budget on this test connection only,
 * then a real paid summary preserves both facts through reload and leaves the original visible.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  openAIWorkTextModel,
  OPEN_AI_STAGE_TEXT_DEFAULT,
} from "@sps/shared-utils";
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

if (process.env.LIVE_EMPLOYEE_CONTEXT === "1")
  test("employee.context · сжатие истории сохраняет ранние решения после перезагрузки", async () => {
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
        connectionName: "Context " + run,
        externalAccount: "OpenAI test",
      });
      const { stores } =
        await rbacModuleSubjectApi.ecommerceModuleCatalogContext(scope);
      const target = {
        ...scope,
        storeId: stores.find((item) => item.slug === storeSlug).id,
        agentSubjectId: employee.employeeId,
      };
      const { connections } =
        await rbacModuleSubjectApi.storeAgentProviderConnections(target);
      const active = connections.find((connection) => connection.active);
      expect(active?.provider).toBe("openai");
      const code = "SPS-" + run;
      const archive = "образец для проверки переноса слов ".repeat(100);
      const first = await askEmployee(
        owner,
        "Код нашего проекта " +
          code +
          ". Не сохраняй в базу. Дальше идёт временный образец текста для вёрстки, его можно забыть. " +
          archive +
          " Ответь только словом Принято, без инструментов.",
      );
      expect(first).toMatch(/принято/i);
      const second = await askEmployee(
        owner,
        "Цвет макета оливковый. Ответь только словом Готово, без инструментов.",
      );
      expect(second).toMatch(/готово/i);
      const details = owner.getByRole("button", { name: /^Контекст / });
      await details.click();
      const lastInput = Number(
        (
          await owner.getByRole("dialog").locator("dd").first().innerText()
        ).replace(/[^0-9]/g, ""),
      );
      expect(lastInput).toBeGreaterThan(500);
      await owner.keyboard.press("Escape");
      const model = OPEN_AI_STAGE_TEXT_DEFAULT.modelId;
      const {
        inputUsdPerMillion,
        outputUsdPerMillion,
        cachedInputUsdPerMillion,
        cacheWriteUsdPerMillion,
      } = openAIWorkTextModel(model);
      await rbacModuleSubjectApi.rotateStoreProvider({
        ...target,
        connectionId: active.id,
        data: {
          expectedVersion: active.version,
          secret: key,
          models: [
            {
              model,
              capability: "text",
              terms: {
                maxInputTokens: lastInput + 60,
                maxOutputTokens: 2048,
                maxCostUsd: "5",
                settlementCurrency: "usd",
                workMultiplier: "1",
                version: "browser-context",
                inputUsdPerMillion,
                outputUsdPerMillion,
                cachedInputUsdPerMillion,
                cacheWriteUsdPerMillion,
              },
            },
          ],
        },
      });
      console.info("Тестовый лимит входа", lastInput + 60);
      const reload = async () => {
        await owner.reload({ waitUntil: "domcontentloaded" });
        await owner.getByRole("meter", { name: "Контекст" }).waitFor();
        await owner
          .getByRole("log", { name: "Сообщения" })
          .getByText(archive.trim(), { exact: false })
          .first()
          .waitFor();
      };
      await reload();
      const third = await askEmployee(
        owner,
        "Назови код нашего проекта и цвет макета. Используй только эту беседу.",
      );
      expect(third).toContain(code);
      expect(third).toMatch(/оливков/i);
      await details.click();
      await owner
        .getByText(/Агент использовал резюме/)
        .waitFor({ timeout: 15000 });
      await owner.keyboard.press("Escape");
      console.info("Код проекта и цвет сохранились при сжатии");
      await reload();
      expect(
        await askEmployee(
          owner,
          "Повтори только код из первого сообщения без инструментов.",
        ),
      ).toContain(code);
      await details.click();
      await owner
        .getByText(/Агент использовал резюме/)
        .waitFor({ timeout: 15000 });
      await owner.keyboard.press("Escape");
    } finally {
      try {
        if (owner && employee) await revokeEmployeeKey(owner, employee);
      } finally {
        await browser.close();
        await servers?.stop();
      }
    }
  }, 1200000);
