import { newContext } from "../browser-chromium.mjs";
import { expect } from "bun:test";
import { randomUUID } from "node:crypto";

const signIn = "/ru/rbac/subject/authentication/email-and-password";
const authentication = "/api/rbac/subjects/authentication/";

export function credentials(run) {
  const email = "auth-" + randomUUID() + "@example.test";
  run?.emails.add(email);
  return { email, password: randomUUID() + "Aa3!" };
}

export function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

export function link(page, name) {
  return page.getByRole("link", { name, exact: true });
}

const password = (page) =>
  page.getByRole("textbox", { name: /^Пароль(?: |$)/ });
export const confirmation = (page) =>
  page.getByRole("textbox", { name: /^Повторите пароль/ });

export async function visit(page, path) {
  const response = await page.goto(path, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  expect(response.ok()).toBe(true);
}

export async function session(page, authenticated) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "GET" &&
        new URL(r.url()).pathname === authentication + "me",
    ),
    visit(page, "/ru/ecommerce"),
  ]);
  expect(response.status()).toBe(200);
  const { data } = await response.json();
  expect(data.id).toBeTruthy();
  expect(data.authenticated).toBe(authenticated);
  if (authenticated)
    await page.getByRole("button", { name: /меню аккаунта/ }).waitFor();
  else await link(page, "Войти").waitFor();
  return data.id;
}

export async function visitor(browser, servers, run) {
  const context = await newContext(browser, servers);
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  expect(await context.cookies()).toHaveLength(0);
  const id = await session(page, false);
  run.guests.add(id);
  return { page, id };
}

export async function submit(page, name, operation, status) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname ===
          authentication + "email-and-password/" + operation,
    ),
    button(page, name).click(),
  ]);
  expect(response.status()).toBe(status);
  return response;
}

export async function mismatch(page, value) {
  await password(page).fill(value);
  await confirmation(page).fill(value + "x");
}

async function checkRegistrationMismatch(page, value) {
  await mismatch(page, value);
  await button(page, "Создать аккаунт").click();
  await page
    .getByRole("main")
    .getByText("Пароли не совпадают.", { exact: true })
    .waitFor();
}

export async function register(
  page,
  servers,
  account,
  { checkConfirmation = false, duplicate = false, onMissingCode } = {},
) {
  await link(page, "Войти").click();
  await link(page, "Создать аккаунт").click();
  await page.waitForURL(signIn + "/registration");
  await page.getByLabel("Электронная почта").fill(account.email);
  const start = servers.messages.length;
  const sent = await submit(
    page,
    "Отправить код подтверждения",
    "registration/code",
    202,
  );
  const { data } = await sent.json();
  const nextSend = Date.now() + data.retryAfterSeconds * 1000;
  const letter = await openLetter(page, servers, account.email, start);
  const codes =
    (await letter.locator("body").innerText()).match(/\b\d{6}\b/g) ?? [];
  await letter.close();
  expect(codes.length).toBe(1);
  await page.getByRole("checkbox", { name: /Я принимаю/ }).check();
  const code = page.getByLabel("Код подтверждения");
  if (onMissingCode) {
    await password(page).fill(account.password);
    await confirmation(page).fill(account.password);
    expect(await code.inputValue()).toBe("");
    await button(page, "Создать аккаунт").click();
    expect(
      await code.evaluate(
        (field) =>
          field.validity.valueMissing && document.activeElement === field,
      ),
    ).toBe(true);
    await onMissingCode();
  }
  await code.fill(codes[0]);
  if (checkConfirmation)
    await checkRegistrationMismatch(page, account.password);
  else await password(page).fill(account.password);
  await confirmation(page).fill(account.password);
  await submit(page, "Создать аккаунт", "registration", duplicate ? 409 : 201);
  if (duplicate) {
    await page
      .getByRole("alert")
      .filter({ hasText: "Для этого адреса уже есть пароль." })
      .waitFor();
    await link(page, "Восстановить пароль").waitFor();
  } else {
    await page.waitForURL((url) => !url.pathname.startsWith(signIn));
    await page.getByRole("button", { name: /меню аккаунта/ }).waitFor();
  }
  return nextSend;
}

export async function submitLogin(page, account, rejected = false) {
  await page.getByLabel("Электронная почта").fill(account.email);
  await password(page).fill(account.password);
  await submit(page, "Войти", "authentication", rejected ? 401 : 201);
}

export async function login(page, account, rejected = false) {
  await submitLogin(page, account, rejected);
  if (rejected) {
    await page
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: /\S/ })
      .waitFor();
    await button(page, "Войти").waitFor();
  } else {
    await page.waitForURL((url) => !url.pathname.startsWith(signIn));
    await page.getByRole("button", { name: /меню аккаунта/ }).waitFor();
  }
}

async function openLetter(page, servers, email, start) {
  // Password recovery acknowledges the request before SES accepts the letter.
  for (let attempt = 0; attempt < 150; attempt++) {
    const message = servers.messages.slice(start).find((m) => m.to === email);
    if (message) {
      const letter = await page.context().newPage();
      await letter.setContent(message.html);
      return letter;
    }
    await Bun.sleep(200);
  }
  throw new Error("No email for the current visitor reached local SES");
}

export async function openRecovery(page, servers, email, start) {
  const letter = await openLetter(page, servers, email, start);
  const reset = letter.getByRole("link", {
    name: /Reset password|Сбросить пароль/,
  });
  const url = new URL(await reset.getAttribute("href"));
  expect(url.origin).toBe(servers.host);
  expect(url.pathname).toBe(signIn + "/reset-password");
  expect(new URLSearchParams(url.hash.slice(1)).has("code")).toBe(true);
  const target =
    (await reset.getAttribute("target")) === "_blank"
      ? letter.waitForEvent("popup")
      : Promise.resolve(letter);
  const [form] = await Promise.all([target, reset.click()]);
  await button(form, "Сохранить пароль").waitFor();
  return form;
}
