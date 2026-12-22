import { expect } from "bun:test";
import { steps } from "./steps.mjs";

export async function register(
  page,
  servers,
  account,
  { duplicate = false } = {},
) {
  const { code, nextSend } = await steps.requestRegistrationCode(
    page,
    servers,
    account.email,
  );
  const response = await steps.sendRegistration(page, account, code);
  expect(response.status()).toBe(duplicate ? 409 : 201);
  if (duplicate) await steps.waitForRecoveryOffer(page);
  else await steps.waitForAccount(page);
  return nextSend;
}
