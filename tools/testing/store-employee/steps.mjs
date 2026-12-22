import { expect } from "bun:test";
import { button, link } from "../authentication/session.mjs";
import { choose } from "../browser-chromium.mjs";

const storeSections = (page) =>
  page.getByRole("navigation", { name: "Разделы магазина" });

export async function openStoreManagement(page) {
  await page.getByRole("button", { name: /меню аккаунта/ }).click();
  await Promise.all([
    page.waitForURL("**/ru/crm/workspace"),
    page.getByRole("menuitem", { name: "Мои магазины" }).click(),
  ]);
  await page.getByRole("heading", { name: "Мои магазины" }).waitFor();
}

export async function createStore(page, storeName) {
  await openStoreManagement(page);
  await link(page, "Создать магазин").click();
  await page.getByLabel("Название магазина", { exact: true }).fill(storeName);
  await Promise.all([
    page.waitForURL(/\/ecommerce\/stores\/[^/]+\/settings$/),
    button(page, "Создать магазин").click(),
  ]);
  await storeSections(page).waitFor();
  return new URL(page.url()).pathname.replace(/\/settings$/, "");
}

export async function createEmployee(page, name) {
  await link(storeSections(page), "Сотрудники").click();
  await link(page, "Добавить сотрудника").click();
  await page.getByLabel("Имя сотрудника", { exact: true }).fill(name);
  await Promise.all([
    page.waitForURL(/\/employees\/(?!new$)[\w-]+$/),
    button(page, "Создать сотрудника").click(),
  ]);
  await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
  const employeeUrl = new URL(page.url()).pathname;
  return { employeeUrl, employeeId: employeeUrl.split("/").at(-1), name };
}

const keyRegion = (page) =>
  page.getByRole("region", { name: "API-ключ агента" });

export async function connectEmployeeOpenAI(
  page,
  { key, connectionName, externalAccount },
) {
  if (!key || !connectionName || !externalAccount) {
    throw new Error("An OpenAI test connection and account are required");
  }
  const region = keyRegion(page);
  await region.getByLabel("Провайдер", { exact: true }).selectOption("openai");
  await region
    .getByLabel("Название подключения", { exact: true })
    .fill(connectionName);
  await region
    .getByLabel("Название или ID аккаунта у провайдера", { exact: true })
    .fill(externalAccount);
  const field = region.getByLabel("Новый API-ключ", { exact: true });
  await field.waitFor();
  try {
    await field.fill(key);
  } catch {
    throw new Error("The employee provider key could not be entered");
  }
  await button(region, "Сохранить ключ").click();
  await region
    .getByText(`Ключ задан · OpenAI · ${connectionName} · ${externalAccount}`, {
      exact: true,
    })
    .waitFor();
  // Check only whether the field is empty so a failing assertion cannot expose the key.
  expect((await field.inputValue()) === "").toBe(true);
}

export async function createEmployeePayoutAccount(page) {
  const region = page.getByRole("region", { name: "Выплаты исполнителю" });
  await button(region, "Создать USD-счёт исполнителя").click();
  const status = region.getByText(/^Счёт для выплат — /);
  await status.waitFor();
  return status.innerText();
}

async function openEmployeeProfile(page, name) {
  const staffChat = page.getByRole("region", { name: "Служебный чат" });
  const setup = button(staffChat, "Подключить служебный чат");
  const profile = button(staffChat, `Открыть профиль «${name}»`);
  await setup.or(profile).waitFor();
  if (await setup.isVisible()) await setup.click();
  await profile.click();
  const sidebar = page.getByRole("dialog", { name: "Данные профиля" });
  await sidebar.waitFor();
  return sidebar;
}

export async function configureEmployeeProfile(
  page,
  { name, description, mcpTitle = "SinglePageStartup MCP" },
) {
  const sidebar = await openEmployeeProfile(page, name);
  if (description) {
    await button(sidebar, `Изменить профиль ${name}`).click();
    const editor = page.getByRole("dialog", { name: "Редактирование профиля" });
    await editor
      .getByRole("textbox", { name: "Описание", exact: true })
      .fill(description);
    await button(editor, "Сохранить профиль").click();
    await editor.waitFor({ state: "hidden" });
  }

  await button(sidebar, `Настроить MCP-серверы для профиля «${name}»`).click();
  const dialog = page.getByRole("dialog", { name: "Настройки серверов MCP" });
  const mcp = dialog.getByRole("checkbox", { name: mcpTitle, exact: true });
  await mcp.check();
  await button(dialog, "Сохранить").click();
  await dialog.waitFor({ state: "hidden" });
  await sidebar.getByText(mcpTitle, { exact: true }).waitFor();
  await button(sidebar, "Закрыть профиль").click();

  // Read the saved profile again through the normal page after a full reload.
  await page.reload({ waitUntil: "domcontentloaded" });
  const saved = await openEmployeeProfile(page, name);
  await saved.getByText(mcpTitle, { exact: true }).waitFor();
  if (description) {
    await button(saved, `Изменить профиль ${name}`).click();
    const editor = page.getByRole("dialog", { name: "Редактирование профиля" });
    const field = editor.getByRole("textbox", {
      name: "Описание",
      exact: true,
    });
    await field.waitFor();
    expect(await field.inputValue()).toBe(description);
    await button(editor, "Закрыть").click();
  }
  await button(saved, "Закрыть профиль").click();
}

const modelLabel = "Используемая модель";
const modelId = "gpt-6.2-sol";
const reasoningLabel = "Режим рассуждения";

async function chooseSolHigh(page) {
  await button(page, modelLabel).click();
  await page.getByRole("searchbox", { name: "Поиск модели" }).fill(modelId);
  await page.getByRole("button", { name: /\bgpt-6\.2-sol\b/ }).click();
  await button(page, reasoningLabel).click();
  await page
    .getByRole("menuitemradio", { name: "Высокий", exact: true })
    .click();
}

async function verifySolHigh(page) {
  await button(page, modelLabel).getByText(modelId, { exact: true }).waitFor();
  await button(page, reasoningLabel)
    .getByText("Высокий", { exact: true })
    .waitFor();
}

const invoiceAfterPreview = "Выставить счёт после отправки черновика";
const invoiceOnApproval =
  "Выставить счёт после одобрения последнего черновика клиентом";

async function fillStage(page, stage) {
  await page.getByLabel("Название этапа", { exact: true }).fill(stage.name);
  await choose(page, page, "Формат результата", stage.output ?? "Ответ в чате");
  await chooseSolHigh(page);
  await page.getByLabel("Инструкция", { exact: true }).fill(stage.instruction);
  if (stage.evidenceInstruction) {
    await page
      .getByLabel("Когда переходить к следующему этапу", { exact: true })
      .fill(stage.evidenceInstruction);
  }
  if (stage.missingDataInstruction) {
    await page
      .getByLabel("Что делать, пока условие не выполнено", { exact: true })
      .fill(stage.missingDataInstruction);
  }
  if (stage.invoiceAfterResult) {
    const invoice =
      stage.output === "PDF" ? invoiceAfterPreview : invoiceOnApproval;
    await page.getByRole("checkbox", { name: invoice, exact: true }).check();
  }
}

async function verifyStage(page, stage) {
  await verifySolHigh(page);
  const name = page.getByLabel("Название этапа", { exact: true });
  await name.waitFor();
  expect(await name.inputValue()).toBe(stage.name);
  await page
    .getByRole("combobox", { name: "Формат результата", exact: true })
    .getByText(stage.output ?? "Ответ в чате", { exact: true })
    .waitFor();
  expect(
    await page.getByLabel("Инструкция", { exact: true }).inputValue(),
  ).toBe(stage.instruction);
  expect(
    await page
      .getByLabel("Когда переходить к следующему этапу", { exact: true })
      .inputValue(),
  ).toBe(stage.evidenceInstruction ?? "");
  expect(
    await page
      .getByLabel("Что делать, пока условие не выполнено", { exact: true })
      .inputValue(),
  ).toBe(stage.missingDataInstruction ?? "");
  if (stage.invoiceAfterResult) {
    const invoice =
      stage.output === "PDF" ? invoiceAfterPreview : invoiceOnApproval;
    expect(
      await page
        .getByRole("checkbox", { name: invoice, exact: true })
        .isChecked(),
    ).toBe(true);
  }
}

export async function createIndividualServiceFunnel(
  page,
  { name, employeeName, goal, stages },
) {
  expect(stages.length).toBeGreaterThan(0);
  await link(storeSections(page), "Воронки").click();
  await link(page, "Новая воронка").click();
  await page.getByLabel("Название воронки", { exact: true }).fill(name);
  await choose(page, page, "Тип воронки", "Индивидуальная услуга");
  await choose(page, page, "ИИ-сотрудник воронки", employeeName);
  await page.getByLabel("Цель воронки", { exact: true }).fill(goal);

  const stageList = page.getByRole("complementary", { name: "Этапы" });
  for (const [index, stage] of stages.entries()) {
    if (index) await button(stageList, "Добавить этап").click();
    await fillStage(page, stage);
  }
  await Promise.all([
    page.waitForURL(/\/crm\/funnels\/(?!new$)[^/]+$/),
    button(page, "Создать воронку").click(),
  ]);
  const funnelUrl = new URL(page.url()).pathname;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Редактор воронки" }).waitFor();
  expect(
    await page.getByLabel("Название воронки", { exact: true }).inputValue(),
  ).toBe(name);
  await page
    .getByRole("combobox", { name: "ИИ-сотрудник воронки", exact: true })
    .getByText(employeeName, { exact: true })
    .waitFor();
  expect(
    await page.getByLabel("Цель воронки", { exact: true }).inputValue(),
  ).toBe(goal);
  const persistedStages = stageList.getByRole("listitem");
  expect(await persistedStages.count()).toBe(stages.length);
  for (const [index, stage] of stages.entries()) {
    const row = persistedStages.nth(index);
    await button(row, stage.name).click();
    await row
      .getByRole("button", { name: stage.name, exact: true, pressed: true })
      .waitFor();
    await verifyStage(page, stage);
  }
  return { funnelUrl, funnelSlug: funnelUrl.split("/").at(-1), name };
}
