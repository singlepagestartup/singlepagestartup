/**
 * BDD Scenario: владелец меняет пароль в настройках аккаунта.
 * Given: зарегистрированный пользователь вошёл с паролем.
 * When: в настройках способов входа он вводит текущий и новый пароли, сначала
 * с ошибкой при повторе нового пароля, затем с правильным повтором.
 * Then: при ошибке форма показывает предупреждение, старый пароль по-прежнему
 * открывает аккаунт в другом браузере. После исправления форма сообщает об
 * успехе. При новом входе старый пароль отклоняется, а новый открывает тот же
 * аккаунт с прежним адресом почты.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "./registration.mjs";
import { session } from "./session.mjs";
import { steps } from "./steps.mjs";

export async function changePassword(visitors) {
  const account = visitors.account();
  const owner = await visitors.arrive();
  await register(owner.page, visitors.servers, account);
  assert.equal(await session(owner.page, true), owner.id);

  await steps.openAccountSettings(owner.page);
  assert.equal(await steps.readAccountEmail(owner.page), account.email);
  await steps.openChangePassword(owner.page);
  const next = { ...account, password: randomUUID() + "Aa3!" };
  const mismatch = await steps.tryPasswordConfirmation(
    owner.page,
    account.password,
    next.password,
    next.password + "x",
  );
  assert.ok(mismatch.trim(), "Missing password confirmation warning");

  const unchanged = await visitors.arrive();
  assert.notEqual(unchanged.id, owner.id);
  assert.equal(await steps.signInFromStore(unchanged.page, account), 201);
  assert.equal(await session(unchanged.page, true), owner.id);
  await unchanged.page.context().close();

  const updated = await steps.confirmPasswordChange(owner.page, next.password);
  assert.equal(updated.status(), 201);
  const { data } = await updated.json();
  assert.ok(data.id);
  assert.equal(data.email, account.email);
  assert.equal(data.provider, "email_and_password");
  const url = new URL(updated.url());
  assert.equal(url.origin, visitors.servers.api);
  assert.equal(
    url.pathname,
    `/api/rbac/subjects/${owner.id}/identities/${data.id}`,
  );
  for (const key of ["password", "salt", "code", "emailVerifiedAt"]) {
    assert.equal(
      Object.hasOwn(data, key),
      false,
      "Private identity field: " + key,
    );
  }
  const saved = await steps.readPasswordChange(owner.page);
  assert.ok(saved.notice.trim(), "Missing password change confirmation");
  assert.equal(saved.formOpen, false, "Password change form stayed open");
  await owner.page.context().close();

  const rejected = await visitors.arrive();
  assert.notEqual(rejected.id, owner.id);
  assert.equal(await steps.signInFromStore(rejected.page, account, true), 401);
  assert.ok(
    (await steps.readPasswordLoginRefusal(rejected.page)).trim(),
    "Missing sign-in refusal",
  );
  assert.equal(await session(rejected.page, false), rejected.id);
  await rejected.page.context().close();

  const returning = await visitors.arrive();
  assert.notEqual(returning.id, owner.id);
  assert.equal(await steps.signInFromStore(returning.page, next), 201);
  assert.equal(await session(returning.page, true), owner.id);
  await steps.openAccountSettings(returning.page);
  assert.equal(await steps.readAccountEmail(returning.page), account.email);
}
