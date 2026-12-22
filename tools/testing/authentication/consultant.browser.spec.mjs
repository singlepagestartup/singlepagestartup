/**
 * BDD Scenario: выбор услуги по каталогу магазина.
 * Given: у магазина есть опубликованная услуга и настроен консультант.
 * When: гость выбирает эту услугу в чате и возвращается после перезагрузки.
 * Then: он видит описание и цену из каталога, может перейти к заказу и
 * продолжает тот же разговор. Другой посетитель начинает с чистой истории.
 */
import { expect, test } from "bun:test";
import { browserVisitors } from "./visitors.mjs";
import { button, link } from "./session.mjs";

const visitors = browserVisitors({ consultations: true });

const title = "Обложка для YouTube";

async function catalogue(page) {
  const banner = page.getByRole("banner");
  await link(banner, "Главная").click();
  await Promise.all([
    page.waitForURL("**/ru/framework/services"),
    link(banner, "Каталог агентов").click(),
  ]);
  await page.getByRole("heading", { name: "Услуги ИИ-агентов" }).waitFor();
  const service = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });
  const price = await service.getByText(/^\d[\d\s]*₽$/).innerText();
  const description = await service.getByRole("paragraph").first().innerText();
  expect(description.trim()).toBeTruthy();
  return { price, description };
}

async function consultant(page) {
  await button(page, "Консультант").click();
  const panel = page.getByRole("dialog", { name: "Консультант" });
  const messages = panel.getByRole("log", { name: "Сообщения" });
  await messages
    .or(panel.getByRole("alert"))
    .first()
    .waitFor({ timeout: 60000 })
    .catch(async (error) => {
      console.error(
        "Consultant panel:",
        await panel.innerText({ timeout: 1500 }).catch(() => "not open"),
      );
      throw error;
    });
  expect(await panel.getByRole("alert").allInnerTexts()).toEqual([]);
  await panel.getByRole("textbox", { name: "Сообщение" }).waitFor();
  await button(messages, "Мои заказы").first().waitFor();
  return messages;
}

if (process.env.SPS_LIVE_CONSULTATION === "1") {
  /**
   * BDD Scenario: вопрос о цене услуги в свободной форме.
   * Given: у магазина есть активный консультант с тестовым ключом провайдера.
   * When: гость называет канал, спрашивает цену и уточняет состав услуги.
   * Then: консультант называет услугу и цену, помнит название канала. Заказ не оформлен.
   */
  test("consultant.text · Консультант сверяет цену с каталогом и помнит выбор клиента", async () => {
    const { page, id } = await visitors.arrive();
    const { price } = await catalogue(page);
    const messages = await consultant(page);
    const prompt =
      "Мой канал на YouTube называется «Лесной компас». Сколько стоит обложка для него? Назови услугу и цену в рублях. Ответь одним предложением, пока ничего не заказывай.";
    const field = page.getByRole("textbox", { name: "Сообщение", exact: true });
    const ask = async (question) => {
      await field.click();
      await field.fill(question);
      await button(page, "Отправить сообщение").click();
      await messages.getByText(question, { exact: true }).waitFor();
    };
    visitors.retainPaidConversation(id);
    await ask(prompt);
    const reply = messages
      .getByRole("article")
      .filter({ hasText: /обложк/iu })
      .filter({ hasNotText: prompt })
      .last();
    await reply.waitFor({ timeout: 135000 });
    const text = await reply.innerText();
    const amounts = [
      ...text.matchAll(
        /(\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?)\s*(?:₽|руб)/giu,
      ),
    ];
    expect(amounts.map((match) => match[1].replace(/\s/g, ""))).toEqual([
      price.replace(/[^0-9]/g, ""),
    ]);
    expect(text).toMatch(/youtube|ютуб/iu);
    const history = messages.getByRole("article");
    const previous = await history.count();
    await ask(
      "А как называется мой канал и что именно я за эту сумму получу? Ответь кратко. Без оформления заказа.",
    );
    const followUp = history
      .last()
      .filter({ hasText: /лесной компас/iu })
      .filter({ hasNotText: prompt });
    await followUp.waitFor({ timeout: 135000 });
    expect(await history.count()).toBeGreaterThan(previous);
    expect(await followUp.innerText()).toMatch(/обложк|превью|миниатюр/iu);
    if (process.env.SPS_CONSULTATION_SCREENSHOT) {
      await page.screenshot({
        path: process.env.SPS_CONSULTATION_SCREENSHOT,
        animations: "disabled",
      });
    }
    await button(messages, "Мои заказы").first().click();
    await messages
      .getByText("У вас пока нет заказов в этом магазине.", { exact: true })
      .waitFor();
  }, 360000);
} else {
  test("consultant.catalogue · Посетитель находит услугу по цене из каталога и возвращается к разговору", async () => {
    const { page } = await visitors.arrive();
    const { description, price } = await catalogue(page);
    const messages = await consultant(page);
    const order = "Заказать · " + title;
    const checkOffer = async (history) => {
      const offer = history
        .getByRole("article")
        .filter({ has: button(page, order) });
      await button(offer, order).waitFor();
      expect(await button(offer, order).isEnabled()).toBe(true);
      await offer.getByText(title, { exact: true }).waitFor();
      await offer.getByText(description, { exact: true }).waitFor();
      await offer.getByText("Цена: " + price, { exact: true }).waitFor();
    };
    await button(messages, "Каталог").click();
    await button(messages, title).click();
    await checkOffer(messages);
    await button(page, "Закрыть панель").click();
    await Promise.all([
      page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname ===
            "/api/rbac/subjects/authentication/me" && r.ok(),
      ),
      page.reload({ waitUntil: "domcontentloaded" }),
    ]);
    await checkOffer(await consultant(page));
    await page.context().close();

    const other = await visitors.arrive();
    await catalogue(other.page);
    const fresh = await consultant(other.page);
    expect(await button(fresh, order).count()).toBe(0);
    expect((await fresh.innerText()).includes(description)).toBe(false);
    await button(fresh, "Каталог").waitFor();
  }, 240000);
}
