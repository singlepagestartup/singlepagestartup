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

const navigationTimeout = 120000;

export async function visit(page, path) {
  const response = await page.goto(path, {
    waitUntil: "domcontentloaded",
    timeout: navigationTimeout,
  });
  expect(response.ok()).toBe(true);
}

// A registration redirect can leave a session request from the previous page in flight.
async function sessionAfterNavigation(page) {
  await page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
    timeout: navigationTimeout,
  });
  const response = await page.waitForResponse(
    (r) =>
      r.request().method() === "GET" &&
      new URL(r.url()).pathname === authentication + "me",
    { timeout: navigationTimeout },
  );
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

export async function session(page, authenticated) {
  const [data] = await Promise.all([
    sessionAfterNavigation(page),
    visit(page, "/ru/ecommerce"),
  ]);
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

async function submitForm(page, name, operation) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname ===
          authentication + "email-and-password/" + operation,
    ),
    button(page, name).click(),
  ]);
  return response;
}

export async function submit(page, name, operation, status) {
  const response = await submitForm(page, name, operation);
  expect(response.status()).toBe(status);
  return response;
}

export async function mismatch(page, value) {
  await password(page).fill(value);
  await confirmation(page).fill(value + "x");
}

export async function requestRegistrationCode(
  page,
  servers,
  email,
  { resend = false } = {},
) {
  if (!resend) {
    await link(page, "Войти").click();
    await link(page, "Создать аккаунт").click();
    await page.waitForURL(signIn + "/registration");
    await page.getByLabel("Электронная почта").fill(email);
  }
  const action = resend ? "Отправить новый код" : "Отправить код подтверждения";
  if (resend) await button(page, action).waitFor({ timeout: 90000 });
  const start = servers.messages.length;
  const sent = await submit(page, action, "registration/code", 202);
  const { data } = await sent.json();
  const nextSend = Date.now() + data.retryAfterSeconds * 1000;
  const letter = await openLetter(page, servers, email, start);
  const codes =
    (await letter.locator("body").innerText()).match(/\b\d{6}\b/g) ?? [];
  await letter.close();
  expect(codes.length).toBe(1);
  return { code: codes[0], nextSend };
}

async function fillRegistration(page, account, code) {
  await page.getByRole("checkbox", { name: /Я принимаю/ }).check();
  if (code !== undefined) await page.getByLabel("Код подтверждения").fill(code);
  await password(page).fill(account.password);
  await confirmation(page).fill(account.password);
}

export async function tryWithoutCode(page, account) {
  await fillRegistration(page, account);
  await button(page, "Создать аккаунт").click();
  return page
    .getByLabel("Код подтверждения")
    .evaluate(
      (field) =>
        field.value === "" &&
        field.validity.valueMissing &&
        document.activeElement === field,
    );
}

export async function tryMismatchedPasswords(page, account, code) {
  await fillRegistration(page, account, code);
  await confirmation(page).fill(account.password + "x");
  await button(page, "Создать аккаунт").click();
  const warning = page
    .getByRole("main")
    .getByText("Пароли не совпадают.", { exact: true });
  await warning.waitFor();
  return warning.innerText();
}

export async function sendRegistration(page, account, code) {
  await fillRegistration(page, account, code);
  return submitForm(page, "Создать аккаунт", "registration");
}

export async function waitForAccount(page) {
  await page.waitForURL((url) => !url.pathname.startsWith(signIn));
  await page.getByRole("button", { name: /меню аккаунта/ }).waitFor();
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
    await waitForAccount(page);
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
