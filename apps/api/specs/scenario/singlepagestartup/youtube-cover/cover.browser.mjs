import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const cwd = fileURLToPath(new URL("../../../../", import.meta.url));
const artifacts = resolve(cwd, "../../.artifacts");
const root = resolve(artifacts, "youtube-cover") + "/";
const live = process.argv
  .find((arg) => arg.startsWith("--verify-live="))
  ?.slice("--verify-live=".length);
if (live !== undefined) {
  assert.match(live, /^[a-z0-9][a-z0-9_-]*$/i);
  assert.equal(process.argv.length, 3, "Live verification is read-only");
}
const run = live ? resolve(root, live) + "/" : root;
const provider = fileURLToPath(
  new URL("./test-utils/provider.ts", import.meta.url),
);
const env = {
  ...process.env,
  MIDDLEWARE_HTTP_CACHE: "true",
  KNOWLEDGE_EMBEDDING_PROVIDER: "openai",
  ALLOWED_BILLING_SERVICE_PROVIDERS: "dummy",
  OPEN_AI_API_KEY: "offline-youtube-cover",
  SPS_COVER_SCENARIO: "1",
};
for (const name of ["draft", "revision"]) {
  const file = resolve(artifacts, "yt-" + name + ".png");
  if (existsSync(file)) env["COVER_" + name.toUpperCase()] ??= file;
}
if (!live)
  assert(
    Boolean(env.COVER_DRAFT) === Boolean(env.COVER_REVISION),
    "Supply both cover fixtures",
  );
if (process.argv.includes("--api")) {
  execFileSync("bun", ["--preload", provider, "server.ts"], {
    cwd,
    env,
    stdio: "inherit",
  });
  process.exit(0);
}
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE ||
    resolve(artifacts, "cover-browser/node_modules/playwright"),
);
const read = async (name) =>
  JSON.parse(await readFile(root + name + ".json", "utf8"));
const fixture = (operation, orderId = "") =>
  execFileSync(
    "bun",
    [
      ...(live ? [] : ["--preload", provider]),
      fileURLToPath(new URL("./test-utils/demo.ts", import.meta.url)),
      operation,
      orderId,
      ...(live ? [run + "download.png"] : []),
    ],
    { cwd, env: live ? process.env : env, stdio: "inherit" },
  );
if (process.argv.includes("--detach")) {
  fixture("detach");
  process.exit(0);
}
test(
  "A customer orders a YouTube cover, approves the revision and pays the designer's store",
  { timeout: 420000 },
  async (t) => {
    const createDemo = process.argv.includes("--create-demo");
    const verifyOnly = !createDemo && !process.argv.includes("--continue");
    if (createDemo) fixture("create");
    else fixture("session");
    if (!verifyOnly) {
      fixture("attach");
      t.after(() => fixture("detach"));
    }
    const buyer = await read("buyer");
    const funnel = await read("funnel");
    const origin = "http://localhost:3000";
    const browser = await chromium.launch({
      channel: process.env.CHROME_CHANNEL || "chrome",
      headless: !process.env.HEADED,
    });
    const page = await browser.newPage({
      locale: "ru-RU",
      viewport: { width: 1440, height: 1000 },
    });
    await page
      .context()
      .addCookies([
        { name: "rbac.subject.jwt", value: buyer.jwt, url: origin },
      ]);
    page.setDefaultTimeout(85000);
    const pageErrors = [];
    page.on("pageerror", (error) =>
      pageErrors.push(error.message.slice(0, 125)),
    );
    page.on("response", (response) => {
      if (
        response.status() >= 400 &&
        !response.url().includes("/authentication/is-authorized")
      )
        console.warn(response.status(), new URL(response.url()).pathname);
    });
    const log = page.getByRole("log");
    const capture = async (name) =>
      page.screenshot({ path: run + name + ".png", fullPage: false });
    const goto = async (url) =>
      page.goto(url, { waitUntil: "domcontentloaded", timeout: 95000 });
    try {
      let order = await read(live ? live + "/order" : "order").catch(
        (error) => {
          if (error.code !== "ENOENT") throw error;
        },
      );
      if (!order) {
        assert(!verifyOnly);
        t.diagnostic(
          "Given a funded shop and buyer, a designer and a fixed-result offer at 500 RUB",
        );
        await goto(origin + "/ru/framework/services/" + funnel.productSlug);
        const [response] = await Promise.all([
          page.waitForResponse(
            (r) =>
              r.request().method() === "POST" &&
              r.url().includes("customer-work"),
          ),
          page
            .getByRole("button", {
              name: "Заказать и открыть чат",
              exact: true,
            })
            .click(),
        ]);
        assert.equal(response.ok(), true);
        const { data } = await response.json();

        order = {
          orderId: data.orderId,
          chatId: data.chatId,
          threadId: data.threadId,
        };
        assert(order.chatId && order.threadId && order.orderId);
        await writeFile(root + "order.json", JSON.stringify(order), {
          mode: 0o600,
        });
        await page.waitForURL("**/threads/" + order.threadId);
      } else
        await goto(
          origin +
            "/ru/social/chats/" +
            order.chatId +
            "/threads/" +
            order.threadId,
        );
      await log.waitFor();
      if (!verifyOnly) {
        t.diagnostic(
          "When the buyer answers the four questions, selects a concept and requests one revision",
        );
        const say = async (text) => {
          if ((await log.innerText()).includes(text)) return;
          console.log("Покупатель", text);
          const input = page.locator("textarea:visible").last();
          await input.fill(text);
          await input.press("Enter");
          await log.getByText(text, { exact: false }).first().waitFor();
        };
        const expectText = async (text) => {
          await log.getByText(text, { exact: false }).first().waitFor();
          console.log("Дизайнер", text);
        };
        await expectText("Какой сюжет");
        await say("Покупка квартиры в новом доме у Невы");
        await expectText("Какой шрифт");
        await say("крупный жирный гротеск");
        await expectText("Какой точный текст");
        await say("НОВОСТРОЙКИ СПБ");
        await expectText("Какой персонаж");
        await say("доброжелательный риелтор в тёмно-синем пиджаке");
        for (const text of [
          "Семейный двор",
          "Вид на Неву",
          "Ключи от квартиры",
          "Какой вариант выбираете",
        ])
          await expectText(text);
        await capture("concepts");
        await say("Выбираю вариант №2 с риелтором слева");
        const preview = log.locator("img[src^='blob:']");
        const checkPicture = async (count) => {
          await preview
            .nth(count - 1)
            .waitFor({ state: "visible", timeout: 95000 });
          await preview.nth(count - 1).evaluate((img) => img.decode());
          assert.equal(await preview.count(), count);
          assert.equal(await log.getByText(/Счёт №.*на сумму/).count(), 0);
          await capture("preview-" + count);
        };
        await checkPicture(1);
        await say("Пожалуйста, перенесите риелтора вправо, а текст влево");
        await checkPicture(2);
        await say("Обложку с риелтором справа согласовываю. Выставьте счёт.");
        await expectText(/Счёт №.*на сумму 500/);
        await capture("invoice");

        t.diagnostic(
          "Then both previews appear before the invoice and the original is withheld",
        );
        fixture("before", order.orderId);
        t.diagnostic("When the buyer confirms payment from the RUB account");
        const wallet = log.locator("details").filter({ hasText: "С кошелька" });
        await wallet.locator("summary").click();
        await wallet
          .getByRole("button", { name: "Получить условия оплаты" })
          .click();
        const confirm = wallet.getByRole("button", {
          name: "Подтвердить оплату",
        });
        await confirm.waitFor();
        assert.match(
          await wallet.innerText(),
          /Итого спишется\s*·\s*500\s*RUB/i,
        );
        await capture("payment");
        await confirm.click();
        await log
          .getByText(/Оплата подтверждена\. Оригинал/i)
          .first()
          .waitFor();
        await capture("paid");
      }
      await log.getByText("result.png", { exact: false }).first().waitFor();
      await log
        .getByText("Чек об оплате заказа", { exact: false })
        .first()
        .waitFor();

      t.diagnostic(
        "Then the store and agent receive their payments, the buyer gets the agreed file and CRM closes",
      );
      if (live) {
        await log
          .getByRole("button", { name: "Открыть result.png", exact: true })
          .click();
        const dialog = page.getByRole("dialog");
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          dialog.getByText("Скачать", { exact: true }).click(),
        ]);
        await download.saveAs(run + "download.png");
        await dialog.getByRole("button", { name: "Закрыть" }).click();
      }
      fixture(
        live ? "verify-live" : verifyOnly ? "verify" : "after",
        order.orderId,
      );
      await page
        .getByText(/Заказ завершён/)
        .first()
        .waitFor();
      const images = log.locator("img[src^='blob:']");
      await images.nth(3).waitFor();
      await images.evaluateAll((nodes) =>
        Promise.all(nodes.map((img) => img.decode())),
      );
      assert.equal(await log.getByText(/Счёт №.*на сумму 500/).count(), 1);
      assert.equal(
        await log.locator("details").filter({ hasText: "С кошелька" }).count(),
        0,
      );
      assert.deepEqual(pageErrors, []);
      await images
        .nth(2)
        .evaluate((img) => img.scrollIntoView({ block: "center" }));
      await capture("delivery");
      console.info("Order verified", page.url());
    } catch (error) {
      await capture("failure").catch(() => {});
      throw error;
    } finally {
      await browser.close();
    }
  },
);
