/**
 * BDD Scenario: генерация в служебном чате.
 * Given владелец подключил OpenAI сотруднику.
 * When он создаёт две иллюстрации, просит на японском описать последнюю
 * и на испанском поставить первую обложкой,
 * Then во время работы виден статус сотрудника. Обложка совпадает с первой
 * картинкой. Обе исходные картинки в чате доступны только участникам.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import sharp from "sharp";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import {
  askEmployee,
  newPage,
  openEmployeeStore,
  revokeEmployeeKey,
} from "./merchant.mjs";
import { steps } from "./steps.mjs";

if (process.env.LIVE_EMPLOYEE_IMAGE === "1")
  test("employee.image · копирайтер рисует через Astra и напрямую через GPT Image", async () => {
    const { OPEN_AI_API_KEY: key } = parse(readFileSync("apps/api/.env"));
    if (!key) throw new Error("Provide OPEN_AI_API_KEY in apps/api/.env");
    const run = randomUUID().slice(0, 8);
    const browser = await launchBrowser();
    let servers, owner, employee;
    try {
      servers = await startBrowserServers({ liveMcp: true });
      owner = await newPage(browser, servers);
      const { work, before, scope } = await openEmployeeStore(
        owner,
        servers,
        run,
      );
      const { profiles } = await rbacModuleSubjectApi.articleWorkspace(scope);
      const author = { ...scope, socialModuleProfileId: profiles[0].id };
      const title = "Webpack и Turbopack " + run;
      const draft = await rbacModuleSubjectApi.createArticle({
        ...author,
        data: {
          requestId: randomUUID(),
          title: { ru: title },
          description: {
            ru: JSON.stringify({
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text: title }] },
              ],
            }),
          },
        },
      });
      employee = await steps.createEmployee(owner, "Копирайтер " + run);
      await steps.connectEmployeeOpenAI(owner, {
        key,
        connectionName: "Images " + run,
        externalAccount: "OpenAI test",
      });
      await steps.configureEmployeeProfile(owner, {
        name: "Копирайтер " + run,
        description:
          "Готовь тексты и иллюстрации для блога. Изменяй сайт только по просьбе владельца.",
      });
      const log = owner.getByRole("log", { name: "Сообщения" });
      const images = log.getByRole("list", { name: "Вложения" }).locator("img");
      const choose = async (id, name) => {
        await owner
          .getByRole("button", { name: "Модель ответа", exact: true })
          .click();
        await owner.getByRole("searchbox", { name: "Поиск модели" }).fill(id);
        await owner
          .getByRole("button", { name })
          .first()
          .click({ timeout: 12000 });
      };
      // A private preview has a blob: URL. Compare its bytes to the
      // protected file in the owner's session before checking guest access.
      const downloads = new Set();
      owner.on("request", (request) => {
        if (
          request.method() === "GET" &&
          request.url().includes("/api/private-media/")
        )
          downloads.add(request.url());
      });
      const readImage = async (index) => {
        const image = images.nth(index);
        await image.waitFor({ timeout: 30000 });
        return image.evaluate(
          async (photo, requests) => {
            await photo.decode();
            if (!photo.naturalWidth) throw new Error("Empty image");
            const bytes = new Uint8Array(
              await (await fetch(photo.currentSrc)).arrayBuffer(),
            );
            const urls = new Set([
              ...requests,
              ...performance
                .getEntriesByType("resource")
                .map((entry) => entry.name),
            ]);
            let checked = 0;
            for (const address of urls) {
              const url = new URL(address, location.href);
              if (
                url.origin !== location.origin ||
                !url.pathname.startsWith("/api/private-media/")
              )
                continue;
              const response = await fetch(url, { cache: "no-store" });
              checked++;
              if (!response.ok) continue;
              const file = new Uint8Array(await response.arrayBuffer());
              if (
                file.length === bytes.length &&
                file.every((value, i) => value === bytes[i])
              )
                return url.href;
            }
            throw new Error(
              "No matching private image in " + checked + " downloads",
            );
          },
          [...downloads],
        );
      };
      await choose("gpt-6.3-astra", /^GPT-6[.]3 Astra/);
      const typing = log.getByRole("status").filter({ hasText: /печатает/ });
      const askWhileTyping = async (question) => {
        const [answer] = await Promise.all([
          askEmployee(owner, question, 420000),
          typing.waitFor({ state: "visible", timeout: 60000 }),
        ]);
        await typing.waitFor({ state: "hidden", timeout: 20000 });
        return answer;
      };
      const answer = await askWhileTyping(
        "Сгенерируй изображение для блога. Два рыцаря с эмблемами Webpack и Turbopack на арене. Побеждает Turbopack. Пришли картинку сюда, ничего не публикуй.",
      );
      expect(answer).toMatch(/изображени|иллюстрац|картинк/i);
      const first = await readImage(0);
      console.info("Astra вызвала генератор и прислала изображение");
      const guest = await newPage(browser, servers);
      expect((await guest.request.get(first)).status()).toBe(401);
      await choose("gpt-image-2.5-flare-2026-09-08", /^GPT-Image-2[.]5 Flare/);
      await askEmployee(
        owner,
        "Нарисуй зелёный воздушный шар над рекой, вид сверху.",
        420000,
      );
      const next = await readImage(1);
      expect(next).not.toBe(first);
      await choose("gpt-6.3-astra", /^GPT-6[.]3 Astra/);
      const description = await askWhileTyping(
        "直前に生成した絵に何が描かれていますか？ロシア語で短く答えてください。サイトは変更しないでください。",
      );
      expect(description).toMatch(/шар|аэростат/iu);
      console.info("На вопрос по-японски копирайтер описал второй рисунок");
      const confirmation = await askWhileTyping(
        `Usa la primera ilustración, la de los caballeros, como portada SEO de mi artículo «${title}» mediante MCP. Conserva el artículo como borrador.`,
      );
      const { article } = await rbacModuleSubjectApi.articleWorkspace({
        ...author,
        articleId: draft.id,
      });
      if (!article.cover)
        throw new Error("Обложка не установлена. " + confirmation);
      expect(article.variant).toBe("hidden");
      expect(article.cover).toContain("/publication-images/");
      const cover = await guest.request.get(
        new URL(article.cover, servers.api).href,
      );
      expect(cover.ok()).toBe(true);
      const original = await owner.request.get(first);
      const expected = await sharp(await original.body())
        .rotate()
        .webp()
        .toBuffer();
      expect((await cover.body()).equals(expected)).toBe(true);
      expect((await guest.request.get(first)).status()).toBe(401);
      console.info(
        "Копирайтер через MCP установил именно первую иллюстрацию. Черновик остался закрытым.",
      );
      downloads.clear();
      await owner.reload({ waitUntil: "domcontentloaded" });
      expect(await readImage(0)).toBe(first);
      expect(await readImage(1)).toBe(next);
      expect(await images.count()).toBe(2);
      expect(await steps.readStoreCashDeskBalance(owner, work)).toBeLessThan(
        before,
      );
      console.info("Обе картинки доступны владельцу после перезагрузки");
    } finally {
      try {
        if (owner && employee) await revokeEmployeeKey(owner, employee);
      } finally {
        await browser.close();
        await servers?.stop();
      }
    }
  }, 1200000);
