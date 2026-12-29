import { sendQuestion } from "./order.mjs";
import { join } from "node:path";
import { button, visit } from "../authentication/session.mjs";

const log = (page) => page.getByRole("log", { name: "Сообщения", exact: true });
const delivery = "Оплата подтверждена. Оригинал доступен для скачивания.";
const evidence = process.env.SPS_STORE_SERVICE_ARTIFACTS;

async function capture(page, name) {
  if (evidence) {
    await page.screenshot({
      path: join(evidence, name + ".png"),
      animations: "disabled",
    });
  }
}

export async function inspectShortfall(page, payment) {
  const warning = payment.getByRole("status").filter({
    hasText: "Доступного остатка недостаточно для полного списания.",
  });
  await warning.waitFor();
  await warning.scrollIntoViewIfNeeded();
  await capture(page, "insufficient");
  return {
    disabled: await button(payment, "Получить условия оплаты").isDisabled(),
    canConfirm: await button(payment, "Подтвердить оплату").isVisible(),
    delivered: await log(page).getByText(delivery, { exact: true }).isVisible(),
    paid: await log(page)
      .getByText(/^Оплата заказа подтверждена/)
      .isVisible(),
  };
}

const payment =
  /\/billing-module\/wallets\/[^/]+\/orders\/([^/]+)\/payments\/(prepare|confirm)$/;
function paymentRequest(request) {
  if (request.method() !== "POST") return;
  const match = new URL(request.url()).pathname.match(payment);
  if (match) return { orderId: match[1], action: match[2] };
}
const isConfirmation = (request) =>
  paymentRequest(request)?.action === "confirm";

export async function paymentTerms(page) {
  const response = await page.waitForResponse(
    (response) => paymentRequest(response.request())?.action === "prepare",
  );
  if (!response.ok()) {
    throw new Error(
      `Не удалось получить условия оплаты. HTTP ${response.status()} · ${await response.text()}`,
    );
  }
  return (await response.json()).data;
}

// Hold the browser's own POST until the other tab finishes its action.
export async function confirmAfter(page, action) {
  const pattern = "**/billing-module/wallets/*/orders/*/payments/confirm";
  const gate = Promise.withResolvers();
  const hold = async (route) => {
    if (isConfirmation(route.request()) && !(await gate.promise))
      return route.abort();
    await route.fallback();
  };
  await page.route(pattern, hold);
  try {
    const [request] = await Promise.all([
      page.waitForRequest(isConfirmation),
      button(log(page), "Подтвердить оплату").click(),
    ]);
    const result = await action();
    const response = page.waitForResponse((r) => r.request() === request);
    gate.resolve(true);
    const { orderId } = paymentRequest(request);
    const { paymentIntentId } = request.postDataJSON();
    return {
      status: (await response).status(),
      orderId,
      paymentIntentId,
      result,
    };
  } finally {
    gate.resolve(false);
    await page.unroute(pattern, hold);
  }
}

export async function confirmTwice(first, second) {
  const repeated = await confirmAfter(second, async () => {
    const [accepted] = await Promise.all([
      first.waitForResponse((r) => isConfirmation(r.request())),
      button(log(first), "Подтвердить оплату").click(),
    ]);
    return accepted;
  });
  const accepted = repeated.result;
  return {
    status: [accepted.status(), repeated.status],
    orders: [paymentRequest(accepted.request()).orderId, repeated.orderId],
  };
}

export async function inspectReplacement(page, invoice) {
  const messages = log(page);
  // The invoice stays the same. Only the new message should offer payment.
  const prompts = messages.getByRole("article").filter({
    has: page.getByText(invoice, { exact: true }),
  });
  const files = messages.getByRole("button", { name: /^Открыть .+\.pdf$/i });
  const payment = prompts.nth(1).getByText(/^С кошелька · /);
  await files.nth(1).waitFor();
  await payment.click();
  const review = button(messages, "Получить условия оплаты");
  await review.waitFor();
  await capture(page, "revised-invoice");
  const status = {
    previousCanPay: await prompts
      .first()
      .getByText(/^С кошелька · /)
      .isVisible(),
    canConfirm: await button(messages, "Подтвердить оплату").isVisible(),
    canReview: await review.isEnabled(),
    payments: await messages.getByText(/^Оплата заказа подтверждена/).count(),
    originals: await messages.getByText(delivery, { exact: true }).count(),
    files: await files.count(),
  };
  await payment.click();
  return status;
}

export async function paidOrder(page, screenshot = "paid") {
  const messages = log(page);
  const notice = messages.getByText(delivery, { exact: true });
  await notice.first().waitFor({ timeout: 90000 });
  const confirmation = messages.getByText(
    /^Оплата заказа подтверждена\. Получено 5\s*₽\./,
  );
  await confirmation.first().waitFor();
  const receipt = messages.getByRole("button", {
    name: /^Открыть receipt-.+\.png$/,
  });
  await receipt.first().waitFor();
  await notice.first().scrollIntoViewIfNeeded();
  await capture(page, screenshot);
  return {
    payments: await confirmation.count(),
    receipts: await receipt.count(),
    originals: await notice.count(),
    canPay: await messages.getByText(/^С кошелька · /).isVisible(),
  };
}

function employeeMessages(page, name) {
  return log(page)
    .getByRole("article")
    .filter({ has: button(page, name), hasNotText: "Статус заказа изменился" });
}

async function askEmployee(page, name, question) {
  const replies = employeeMessages(page, name);
  await replies.first().waitFor({ timeout: 150000 });
  const reply = replies.nth(await replies.count());
  await sendQuestion(page, question);
  await reply.waitFor({ timeout: 150000 });
  await log(page)
    .getByRole("status")
    .filter({ hasText: /печатает/ })
    .waitFor({ state: "hidden", timeout: 150000 });
  return reply;
}

export async function askWhileOffline(page, name) {
  const reply = await askEmployee(
    page,
    name,
    "Какие модули есть в SinglePageStartup? Открой GitHub и проверь каталог libs/modules ветки main репозитория singlepagestartup/singlepagestartup. Назови число модулей, перечисли имена и укажи источник.",
  );
  await capture(page, "github-unavailable");
  const messages = log(page);
  return {
    reply: await reply.innerText(),
    invoice: (await messages.getByText(/^Счёт № /).count()) > 0,
    file:
      (await messages
        .getByRole("button", { name: /^Открыть .+\.pdf$/i })
        .count()) > 0,
    payment: (await messages.getByText(/^С кошелька · /).count()) > 0,
  };
}

export async function retryLookup(page, name) {
  const reply = await askEmployee(
    page,
    name,
    "Повтори проверку через браузер на GitHub. Напиши количество каталогов цифрами и ссылку на libs/modules, без файла.",
  );
  const source = reply
    .locator('a[href*="github.com/singlepagestartup/singlepagestartup"]')
    .first();
  await source.waitFor();
  await capture(page, "github-recovered");
  return [await reply.innerText(), await source.getAttribute("href")].join(
    "\n",
  );
}

export async function downloadResult(page, readAnswer) {
  const [file, text] = await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === new URL(page.url()).origin &&
        url.pathname.startsWith("/api/private-media/work/") &&
        response.request().method() === "GET" &&
        response.ok() &&
        /application\/(?:octet-stream|pdf)/.test(
          response.headers()["content-type"] ?? "",
        )
      );
    }),
    readAnswer(page),
  ]);
  return { url: file.url(), text };
}

export async function inspectPrivateResult(
  page,
  subject,
  { orderId, ownerId, artifactUrl, thread },
) {
  await visit(page, "/ru/rbac/subjects/orders/" + orderId);
  await page
    .getByRole("status")
    .filter({ hasText: "Заказ недоступен." })
    .waitFor();
  await capture(page, "private-order");
  const link = new URL(artifactUrl);
  const prefix = "/api/private-media/work/" + ownerId + "/";
  if (
    link.origin !== new URL(page.url()).origin ||
    !link.pathname.startsWith(prefix)
  )
    throw new Error("Expected the buyer's private attachment on this Host");
  // The Host authenticates this request with the current browser's cookies.
  // Exercise the copied link and the same attachment in this visitor's scope.
  const urls = [
    artifactUrl,
    artifactUrl.replace(prefix, "/api/private-media/work/" + subject + "/"),
  ];
  const files = await page.evaluate(async (urls) => {
    const checks = [];
    for (const url of urls) {
      const response = await fetch(url, {
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      });
      checks.push({
        status: response.status,
        bytes: (await response.arrayBuffer()).byteLength,
        filename: response.headers.has("content-disposition"),
      });
    }
    return checks;
  }, urls);
  const orderVisible = await page
    .getByRole("heading", { name: /Заказ №/ })
    .isVisible();
  await visit(page, thread);
  await page
    .getByRole("status")
    .filter({ hasText: "Чат недоступен." })
    .waitFor();
  await capture(page, "private-chat");
  const chatVisible = await log(page).isVisible();
  return { files, orderVisible, chatVisible };
}
