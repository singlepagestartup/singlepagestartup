import { button } from "./session-ui.mjs";

function identity(page) {
  return page
    .getByRole("region", { name: "Способы входа" })
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Почта и пароль", exact: true }),
    });
}

function passwordForm(page) {
  return identity(page).getByRole("region", { name: "Изменить пароль" });
}

function isPasswordChange(request) {
  return (
    request.method() === "PATCH" &&
    /^\/api\/rbac\/subjects\/[^/]+\/identities\/[^/]+$/.test(
      new URL(request.url()).pathname,
    )
  );
}

export async function openChangePassword(page) {
  await button(identity(page), "Изменить пароль").click();
  await passwordForm(page).waitFor();
}

export async function tryPasswordConfirmation(
  page,
  currentPassword,
  password,
  repeat,
) {
  const form = passwordForm(page);
  await form
    .getByLabel("Текущий пароль", { exact: true })
    .fill(currentPassword);
  await form.getByLabel("Новый пароль", { exact: true }).fill(password);
  await form.getByLabel("Повторите новый пароль", { exact: true }).fill(repeat);

  await button(form, "Изменить пароль").click();
  const warning = form
    .getByRole("alert")
    .filter({ hasText: "Новые пароли не совпадают." });
  await warning.waitFor();
  return warning.innerText();
}

export async function confirmPasswordChange(page, password) {
  const form = passwordForm(page);
  await form
    .getByLabel("Повторите новый пароль", { exact: true })
    .fill(password);
  const [response] = await Promise.all([
    page.waitForResponse((response) => isPasswordChange(response.request())),
    button(form, "Изменить пароль").click(),
  ]);
  return response;
}

export async function readPasswordChange(page) {
  const notice = identity(page)
    .getByRole("status")
    .filter({ hasText: "Пароль обновлён." });
  await notice.waitFor();
  return {
    notice: await notice.innerText(),
    formOpen: await passwordForm(page).isVisible(),
  };
}

export async function readPasswordLoginRefusal(page) {
  const status = page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /\S/ });
  await status.waitFor();
  return status.innerText();
}
