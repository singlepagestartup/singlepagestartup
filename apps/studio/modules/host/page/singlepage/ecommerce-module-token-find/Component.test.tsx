/**
 * Given a whole Host page with a simulated bank offer,
 * only an eligible personal account may proceed to the payment preview.
 */
import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import {
  enterText,
  prepareTextInputs,
} from "../../../../../../../tools/studio/testing/text-input";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";

test("the bank offer is mounted inside Host and links to the wallet story in the chosen language", () => {
  const content = JSDOM.fragment(
    renderToStaticMarkup(
      <Page variant="ecommerce-module-token-find" language="en" />,
    ),
  );
  expect(
    content
      .querySelector('[data-ds-block="ecommerce.cart.button-default"]')
      ?.getAttribute("aria-label"),
  ).toBe("Open cart");
  expect(
    content.querySelectorAll("main #wallet-plans input[type=radio]"),
  ).toHaveLength(0);
  expect(content.querySelectorAll("main h1")).toHaveLength(1);
  const form = content.querySelector("main [data-variant=token-find] form")!;
  expect(form.querySelector("input")?.getAttribute("inputmode")).toBe(
    "decimal",
  );
  expect(form.querySelectorAll("select")).toHaveLength(2);
  expect(
    content
      .querySelector("main [data-variant=token-find] a")
      ?.getAttribute("href"),
  ).toContain("rbac-module-subject-me-wallet-accounts--english");
  expect(
    form.querySelector("button[type=submit]")?.hasAttribute("disabled"),
  ).toBe(false);
  expect(form.querySelector("aside")?.textContent).toContain("0.01 ₽");
  expect(form.getAttribute("action")).toBeNull();
  expect(
    content.querySelectorAll('main [data-ds-block="ecommerce.product.card"]'),
  ).toHaveLength(2);
  expect(
    content.querySelectorAll('main [data-ds-block="ecommerce.category.card"]'),
  ).toHaveLength(2);
});

test("no account or bank offer prevents a payment but preserves the wallet link", () => {
  for (const props of [{ empty: true }, { unavailable: true }]) {
    const content = JSDOM.fragment(
      renderToStaticMarkup(
        <Page variant="ecommerce-module-token-find" {...props} />,
      ),
    );
    const section = content.querySelector("main [data-variant=token-find]")!;
    expect(section.querySelector("button[type=submit]:enabled")).toBeNull();
    expect(section.querySelector("a")?.getAttribute("href")).toContain(
      "rbac-module-subject-me-wallet-accounts--default",
    );
    expect(section.querySelector("[role=status],[role=alert]")).toBeTruthy();
  }
});

test("the local deposit cart retains its amount and requires an eligible receiver", async () => {
  const dom = new JSDOM("<body></body>", { url: "http://localhost/" });
  prepareTextInputs(dom.window);
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  // jsdom does not implement native dialog open/close yet.
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "Node",
    "MutationObserver",
    "getComputedStyle",
  ] as const;
  for (const key of keys)
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value: dom.window[key],
    });
  try {
    const { render, fireEvent, within, cleanup } =
      await import("@testing-library/react/pure");
    try {
      const page = render(
        <EcommerceModuleWidget variant="token-find" multipleOffers />,
      );
      const form = within(
        page.container.querySelector<HTMLElement>("[data-variant=token-find]")!,
      );
      fireEvent.click(form.getByRole("radio", { name: "Банк Б" }));
      expect(form.getAllByRole("option").map((o) => o.textContent)).toEqual([
        "RUB",
        "Гончарная мастерская",
      ]);
      fireEvent.click(form.getByRole("radio", { name: "Банк А" }));
      const amount = form.getByLabelText("Сумма, ₽");
      const add = form.getByRole("button", {
        name: "Добавить в корзину",
      }) as HTMLButtonElement;
      enterText(fireEvent, amount, "0.001");
      expect(add.disabled).toBe(true);
      enterText(fireEvent, amount, "720,50");
      expect(add.disabled).toBe(false);
      fireEvent.click(add);
      const cart = within(page.getByRole("dialog", { name: "Корзина" }));

      expect(cart.getByText("720,50 ₽")).toBeTruthy();
      expect(cart.getByRole("option", { name: "cloudpayments" })).toBeTruthy();
      const proceed = cart.getByRole("button", {
        name: "Перейти к оплате",
      }) as HTMLButtonElement;
      expect(proceed.disabled).toBe(true);
      fireEvent.change(
        cart.getByRole("combobox", { name: "Счёт для зачисления" }),
        { target: { value: "4821" } },
      );
      expect(proceed.disabled).toBe(false);
      fireEvent.click(proceed);
      expect(cart.getByRole("status").textContent).toContain(
        "платёж не отправляется",
      );
      fireEvent.click(cart.getByRole("button", { name: "Закрыть" }));
      expect(page.queryByRole("dialog")).toBeNull();
      fireEvent.click(form.getByRole("button", { name: "Открыть корзину" }));
      fireEvent.click(cart.getByRole("button", { name: "Удалить" }));

      expect((amount as HTMLInputElement).value).toBe("720,50");
      expect(add.disabled).toBe(false);
    } finally {
      cleanup();
    }
  } finally {
    for (const key of keys) {
      if (descriptors[key])
        Object.defineProperty(globalThis, key, descriptors[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  }
});
