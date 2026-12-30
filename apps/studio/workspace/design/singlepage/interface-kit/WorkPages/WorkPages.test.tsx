/**
 * BDD Suite: Interactive work pages
 * Given a project inherits the Singlepage examples
 * When a reader changes the view or acts on a record
 * Then the chosen record, feedback and keyboard focus follow that action
 */
import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { prepareTextInputs } from "../../../../../../../tools/studio/testing/text-input";
import { act } from "react";
import WorkPages from "./Component";

async function example(
  id: string,
  check: (view: HTMLElement) => Promise<void>,
) {
  const { window } = new JSDOM("<main></main>");
  prepareTextInputs(window);
  const globals = {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const saved = new Map(
    Object.keys(globals).map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  try {
    const { createRoot } = await import("react-dom/client");
    const root = createRoot(window.document.querySelector("main")!);
    try {
      await act(async () => root.render(<WorkPages />));
      await check(
        window.document.querySelector<HTMLElement>(`[data-specimen="${id}"]`)!,
      );
    } finally {
      await act(async () => root.unmount());
    }
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    window.close();
  }
}

function click(target: HTMLElement) {
  return act(async () => target.click());
}

test("a blank company name keeps focus at the error and a successful submit returns focus to the header", async () => {
  await example("page-header", async (view) => {
    expect(view.querySelector('[role="status"]')?.textContent).toContain(
      "Здесь появятся ваши компании",
    );
    const create = view.querySelector("button")!;
    await click(create);
    const input = view.querySelector("input")!;
    const submit = view.querySelector("form button") as HTMLButtonElement;
    await click(submit);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(view.ownerDocument.activeElement).toBe(input);
    input.value = "Мастерская";
    await click(submit);
    expect(view.querySelector("li")?.textContent).toContain("Мастерская");
    expect(view.querySelector('[role="status"]')).toBeNull();
    expect(view.ownerDocument.activeElement).toBe(create);
    expect(create.getAttribute("aria-expanded")).toBe("false");
  });
});

test("publication summaries are visible in both layouts and after retrying an error", async () => {
  await example("record-cards", async (view) => {
    const button = (title: string) =>
      [...view.querySelectorAll("button")].find((node) =>
        (node.getAttribute("aria-label") ?? node.textContent)?.includes(title),
      )!;
    expect(view.querySelector("li")?.textContent).toContain("шамотом");
    expect(
      view.querySelector("li button, li details, li [aria-expanded]"),
    ).toBeNull();
    await click(button("Список"));
    expect(button("Список").getAttribute("aria-pressed")).toBe("true");
    expect(
      view.querySelector("li button, li details, li [aria-expanded]"),
    ).toBeNull();
    expect(view.querySelector("li")?.textContent).toContain("шамотом");
    await click(button("Загрузка"));
    expect(view.querySelector('[role="status"]')?.textContent).toContain(
      "Загружаем",
    );
    await click(button("Ошибка"));
    expect(view.querySelector('[role="alert"]')).toBeTruthy();
    await click(button("Повторить"));
    expect(view.querySelector("li")?.textContent).toContain("шамотом");
    expect(view.ownerDocument.activeElement).toBe(view.querySelector("input"));
  });
});

test("an empty search keeps the query visible and clearing it restores the publications", async () => {
  await example("record-cards", async (view) => {
    const input = view.querySelector("input")!;
    const window = view.ownerDocument.defaultView!;
    const setValue = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      input.focus();
      setValue.call(input, "Мозаика");
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
      input.dispatchEvent(new window.KeyboardEvent("keyup", { bubbles: true }));
    });
    expect(input.value).toBe("Мозаика");
    expect(view.querySelector('[role="status"]')?.textContent).toContain("нет");
    const clear = [...view.querySelectorAll("button")].find((node) =>
      node.textContent?.includes("Очистить поиск"),
    )!;
    await click(clear);
    expect(input.value).toBe("");
    expect(view.querySelectorAll("li")).toHaveLength(2);
    expect(view.ownerDocument.activeElement).toBe(input);
  });
});

test("account selection updates the announced balance and currency together, including zero", async () => {
  await example("balance-card", async (view) => {
    const accounts = view.querySelectorAll("input");
    const balance = view.querySelector('[aria-live="polite"]')!;
    await click(accounts[1]);
    expect(balance.textContent).toContain("360,00 EUR");
    await click(accounts[2]);
    expect(balance.textContent).toContain("0,00 USD");
    expect(accounts[1].checked).toBe(false);
  });
});

test("order quantities are always visible and stay paired with the right amounts when sorted", async () => {
  await example("amount-table", async (view) => {
    const first = () => view.querySelector("tbody tr")!;
    const sort = view.querySelector<HTMLButtonElement>("thead button")!;
    expect(
      view.querySelector("tbody button, tbody a, tbody [aria-expanded]"),
    ).toBeNull();
    expect(first().textContent).toContain("2 шт.");
    expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("none");
    await click(sort);
    expect(first().textContent).toContain("2435");
    expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("descending");
    expect(first().textContent).toContain("15 шт.");
    await click(sort);
    expect(first().textContent).toContain("2436");
    expect(first().textContent).toContain("2 шт.");
    expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
  });
});
