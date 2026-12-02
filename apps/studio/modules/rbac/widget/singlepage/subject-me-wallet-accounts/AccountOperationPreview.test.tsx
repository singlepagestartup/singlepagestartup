import { expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";
import { AccountOperationPreview } from "./AccountOperationPreview";

test("quotes both currency fields at the demo rate and books an exchange only on confirmation", async () => {
  const dom = new JSDOM("<body></body>", { url: "http://localhost/" });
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
  const { render, fireEvent, cleanup } =
    await import("@testing-library/react/pure");
  try {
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
  } finally {
    cleanup();
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousDocument)
      Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
    dom.window.close();
  }
});
