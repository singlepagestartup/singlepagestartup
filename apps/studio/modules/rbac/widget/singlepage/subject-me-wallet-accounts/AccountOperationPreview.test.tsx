/**
 * BDD Suite: wallet actions in Studio.
 * Given an account with separate rights for history and transfers
 * When a customer opens a quote and loses access
 * Then private amounts disappear and the former customer cannot confirm.
 */
import { expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";

async function inBrowser(
  run: (testing: typeof import("@testing-library/react/pure")) => Promise<void>,
) {
  const dom = new JSDOM("<body></body>", { url: "http://localhost/" });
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
    // Radix detects the DOM when the select module first loads.
    const { AccountOperationPreview } =
      await import("./AccountOperationPreview");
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
    fireEvent.change(get, { target: { value: "100" } });
    expect(give.value).toBe("9100,00");
    fireEvent.change(give, { target: { value: "910" } });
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
      fireEvent.change(account.getByLabelText("Основание"), {
        target: { value: "Оплата" },
      });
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

test("shows debt separately from holds and rejects an unfunded exchange", () =>
  inBrowser(async ({ render, fireEvent }) => {
    const { Component: Widget } = await import("../..");
    const account = render(
      <Widget
        variant="subject-me-wallet-accounts"
        scenario="negative-balance"
      />,
    );
    const balance = account.getByRole("region", { name: "Остаток счёта" });
    expect(balance.textContent).toContain("−30,00 $");
    expect(balance.textContent).toContain(
      "На счёте −10,00 $ · В резерве 20,00 $",
    );
    expect(account.getByText("−1,23")).toBeTruthy();
    expect(account.getByText("−0,30")).toBeTruthy();
    fireEvent.click(account.getByText("Учётная проводка"));
    expect(account.getByText("0,00 $")).toBeTruthy();
    fireEvent.click(account.getByRole("button", { name: "Обменять" }));
    fireEvent.change(account.getByLabelText("Вы отдаёте, USD"), {
      target: { value: "1" },
    });
    expect(account.getByRole("alert").textContent).toContain("недостаточно");
    expect(
      (
        account.getByRole("button", {
          name: "Подтвердить обмен",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  }));
