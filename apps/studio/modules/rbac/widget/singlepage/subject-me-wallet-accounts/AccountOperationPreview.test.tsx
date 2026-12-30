/**
 * BDD Suite: wallet actions in Studio.
 * Given an account with separate rights for history and transfers
 * When a customer opens a quote and loses access
 * Then private amounts disappear and the former customer cannot confirm.
 */
import { expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";
import {
  enterText,
  prepareTextInputs,
} from "../../../../../../../tools/studio/testing/text-input";
import { AccountOperationPreview } from "./AccountOperationPreview";

async function inBrowser(
  run: (testing: typeof import("@testing-library/react/pure")) => Promise<void>,
) {
  const dom = new JSDOM("<body></body>", { url: "http://localhost/" });
  prepareTextInputs(dom.window);
  const keys = [
    "HTMLFormElement",
    "HTMLElement",
    "Node",
    "DocumentFragment",
    "MutationObserver",
    "CustomEvent",
    "Event",
    "HTMLSelectElement",
    "getComputedStyle",
  ] as const;
  const before = keys.map((key) =>
    Object.getOwnPropertyDescriptor(globalThis, key),
  );
  for (const key of keys)
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value: dom.window[key],
    });
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    "document",
  );
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: dom.window,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: dom.window.document,
  });
  const testing = await import("@testing-library/react/pure");
  try {
    await run(testing);
  } finally {
    testing.cleanup();
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousDocument)
      Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
    keys.forEach((key, index) => {
      const descriptor = before[index];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
    dom.window.close();
  }
}
test("quotes both currency fields at the demo rate and books an exchange only on confirmation", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const onComplete = mock(() => {});
    const form = render(
      <AccountOperationPreview
        kind="exchange"
        currency="RUB"
        symbol="₽"
        available="12 000,00"
        onComplete={onComplete}
      />,
    );
    const give = form.getByRole("textbox", {
      name: "Вы отдаёте, RUB",
    }) as HTMLInputElement;
    const get = form.getByRole("textbox", {
      name: "Вы получаете, USD",
    }) as HTMLInputElement;
    const confirm = form.getByRole("button", {
      name: "Подтвердить обмен",
    }) as HTMLButtonElement;
    expect(
      form.queryByRole("button", { name: "Получить котировку" }),
    ).toBeNull();
    expect(confirm.disabled).toBe(true);
    enterText(fireEvent, get, "100");
    expect(give.value).toBe("9100,00");
    enterText(fireEvent, give, "910");
    expect(get.value).toBe("10,00");
    expect(form.getByText("1 USD = 91,00 RUB")).toBeTruthy();
    expect(form.getByText("0,00 RUB")).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ credit: 1000n, debit: 91000n, fee: 0n }),
    );
    expect(form.getByRole("article", { name: "Квитанция" })).toBeTruthy();
  }));

test("removes a revoked balance and shows a denied transfer only after confirmation", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const { Component: Widget } = await import("../..");
    const account = render(
      <Widget variant="subject-me-wallet-accounts" scenario="access-revoked" />,
    );
    const quote = () => {
      enterText(fireEvent, account.getByLabelText("Основание"), "Оплата");
      fireEvent.click(
        account.getByRole("button", { name: "Получить котировку" }),
      );
      return account.getByRole("button", {
        name: "Подтвердить",
      }) as HTMLButtonElement;
    };
    expect(quote().disabled).toBe(false);
    fireEvent.click(account.getByRole("button", { name: "Отозвать доступ" }));
    expect(account.getByRole("alert").textContent).toContain(
      "Доступ к счёту магазина закрыт",
    );
    expect(account.queryByRole("region", { name: "Остаток счёта" })).toBeNull();
    expect(
      account.queryByRole("region", { name: "Последние операции" }),
    ).toBeNull();
    expect(account.queryByRole("button", { name: "Подтвердить" })).toBeNull();
    account.unmount();
    const limited = render(
      <Widget variant="subject-me-wallet-accounts" scenario="history-only" />,
    );
    expect(
      limited.getByRole("region", { name: "Последние операции" }),
    ).toBeTruthy();
    fireEvent.click(limited.getByRole("button", { name: "Перевести" }));
    const confirm = quote();
    expect(confirm.disabled).toBe(false);
    expect(limited.queryByRole("alert")).toBeNull();
    fireEvent.click(confirm);
    expect(limited.getByRole("alert").textContent).toContain(
      "У вас нет права подтвердить перевод.",
    );
    expect(limited.queryByRole("article", { name: "Квитанция" })).toBeNull();
    expect(
      limited.getByRole("region", { name: "Последние операции" }),
    ).toBeTruthy();
  }));

test("the list opens the selected wallet, applies local settings, and returns focus to its row", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const { Component: Widget } = await import("../..");
    const page = render(
      <Widget variant="subject-me-wallet-accounts" view="list" />,
    );
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name }) as HTMLButtonElement;
    expect(page.getAllByRole("row")).toHaveLength(5);
    fireEvent.click(button(/Резервный счёт/));
    expect(button("Перевести").disabled).toBe(true);
    expect(button("Обменять").disabled).toBe(true);
    fireEvent.click(button("Настройки счёта"));
    enterText(fireEvent, page.getByLabelText("Название счёта"), "Путешествия");
    fireEvent.change(page.getByLabelText("Обслуживающий банк"), {
      target: { value: "a" },
    });
    fireEvent.click(page.getByRole("checkbox", { name: /USD/ }));
    fireEvent.click(button("Сохранить изменения"));
    expect(page.getByRole("status").textContent).toContain(
      "Изменения сохранены",
    );
    expect(button("Перевести").disabled).toBe(false);
    expect(button("Обменять").disabled).toBe(false);
    fireEvent.click(button("Все счета"));
    expect(document.activeElement).toBe(button(/Путешествия/));
  }));

test("an empty list creates a named account only after the form is valid", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const { Component: Widget } = await import("../..");
    const page = render(
      <Widget variant="subject-me-wallet-accounts" empty language="en" />,
    );
    const create = () =>
      fireEvent.click(page.getByRole("button", { name: "Create account" }));
    create();
    create();
    expect(page.getByRole("alert").textContent).toContain("account name");
    enterText(fireEvent, page.getByLabelText("Account name"), "Travel");
    create();
    expect(page.getByRole("heading", { level: 1 }).textContent).toBe("Travel");
    expect(page.getByRole("status").textContent).toContain("Account created");
    fireEvent.click(page.getByRole("button", { name: "All accounts" }));
    expect(page.getByRole("button", { name: /Travel/ })).toBeTruthy();
  }));

test("a missing bank response can be checked without booking a second exchange", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const { Component: Widget } = await import("../..");
    const page = render(
      <Widget
        variant="subject-me-wallet-accounts"
        language="en"
        scenario="lost-response"
      />,
    );
    const click = (name: string) =>
      fireEvent.click(page.getByRole("button", { name }));
    click("Exchange");
    enterText(fireEvent, page.getByLabelText("You give, RUB"), "910");
    click("Confirm exchange");
    expect(page.getByRole("alert").textContent).toContain("not responded");
    click("Check transaction");
    expect(page.getByRole("article", { name: "Receipt" })).toBeTruthy();
    click("Close details");
    expect(
      page.getByRole("region", { name: "Account balance" }).textContent,
    ).toContain("125,570.50");
    expect(page.getAllByRole("listitem")).toHaveLength(4);
  }));
