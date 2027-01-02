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
import { Component as RbacModuleWidget } from "../../../../rbac/widget";

test("the bank offer is mounted inside Host and links to the wallet story in the chosen language", () => {
  const content = JSDOM.fragment(
    renderToStaticMarkup(
      <Page
        variant="ecommerce-module-product-slug"
        productSlug="wallet-rub-deposit"
        language="en"
      />,
    ),
  );
  expect(
    content
      .querySelector('[data-ds-block="ecommerce.cart.button-default"]')
      ?.getAttribute("aria-label"),
  ).toBe("Open cart");
  expect(
    content.querySelectorAll("main #wallet-plans input[type=radio]"),
  ).toHaveLength(6);
  for (const [relation, model, variant, count] of [
    ["widgets-to-ecommerce-module-widgets", "widget", "deposit-find", 1],
    ["widgets-to-products", "product", "overview-default", 1],
    ["stores-to-products", "store", "deposit-option", 2],
    ["subjects-to-billing-module-wallets", "wallet", "deposit-option", 2],
    ["stores-to-billing-module-wallets", "wallet", "deposit-option", 2],
    ["wallets-to-currencies", "wallet", "deposit-option", 2],
  ] as const) {
    const links = content.querySelectorAll(
      `main [data-relation="${relation}"][data-id]`,
    );
    expect(links).toHaveLength(count);
    for (const link of links) {
      const endpoint = link.querySelector(
        `[data-model="${model}"][data-variant="${variant}"][data-id]`,
      );
      expect(endpoint).toBeTruthy();
      expect(endpoint!.getAttribute("data-id")).not.toBe(
        link.getAttribute("data-id"),
      );
    }
  }
  expect(
    content.querySelector(
      '[data-variant="ecommerce-module-order-create-default"] [data-variant="deposit-summary"] [data-variant="me-ecommerce-module-product-checkout-default"]',
    ),
  ).toBeTruthy();
  expect(content.querySelectorAll("main h1")).toHaveLength(1);
  const form = content.querySelector("main #wallet-plans")!;
  expect(
    form.querySelector("input[inputmode]")?.getAttribute("inputmode"),
  ).toBe("decimal");
  expect(form.querySelector("select,details")).toBeNull();
  expect(form.querySelector("aside")?.textContent).toContain("Add to cart");
  expect(form.querySelector("aside")?.textContent).toContain(
    "Continue to payment",
  );
  expect(
    content
      .querySelector("main [data-variant=deposit-find] a")
      ?.getAttribute("href"),
  ).toContain("rbac-module-subject-me-money--default");
  expect(
    form.querySelector("button[type=submit]")?.hasAttribute("disabled"),
  ).toBe(false);
  expect(form.querySelector("aside")?.textContent).toContain("1,000 ₽");
  expect(form.querySelector("form")?.getAttribute("action")).toBeNull();
});

test("no account or bank offer prevents a payment but preserves the wallet link", () => {
  for (const props of [{ empty: true }, { unavailable: true }]) {
    const content = JSDOM.fragment(
      renderToStaticMarkup(
        <Page
          variant="ecommerce-module-product-slug"
          productSlug="wallet-rub-deposit"
          {...props}
        />,
      ),
    );
    const section = content.querySelector("main [data-variant=deposit-find]")!;
    expect(section.querySelector("button[type=submit]:enabled")).toBeNull();
    expect(section.querySelector("a")?.getAttribute("href")).toContain(
      "rbac-module-subject-me-money--default",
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
        <RbacModuleWidget
          variant="subject-me-ecommerce-module-deposit-find"
          language="ru"
        />,
      );
      const form = within(
        page.container.querySelector<HTMLElement>(
          "[data-variant=deposit-find]",
        )!,
      );
      fireEvent.click(form.getByRole("radio", { name: "Банк Б" }));
      expect(form.getByRole("radio", { name: /На каждый день/ })).toBeTruthy();
      expect(form.queryByRole("radio", { name: /Личный счёт/ })).toBeNull();
      expect(form.getByText(/15.890,75/)).toBeTruthy();
      fireEvent.click(form.getByRole("radio", { name: "Банк А" }));
      fireEvent.click(form.getByRole("button", { name: "USD" }));
      expect(form.queryByRole("radio", { name: /Накопления/ })).toBeNull();
      expect(
        (form.getByLabelText("Сумма пополнения, $") as HTMLInputElement).value,
      ).toBe("");
      expect(form.queryByText("PayKeeper")).toBeNull();
      fireEvent.click(form.getByRole("radio", { name: "Stripe" }));
      fireEvent.click(form.getByRole("button", { name: "RUB" }));
      expect(form.queryByText("Stripe")).toBeNull();
      fireEvent.click(form.getByRole("radio", { name: "PayKeeper" }));
      fireEvent.click(form.getByRole("radio", { name: /Накопления/ }));
      const amount = form.getByLabelText("Сумма пополнения, ₽");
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
      expect(cart.getByText(/Банк А · PayKeeper/)).toBeTruthy();
      expect(cart.getByText(/7819/)).toBeTruthy();
      const proceed = cart.getByRole("button", {
        name: "Оплатить 720,50 ₽",
      }) as HTMLButtonElement;
      expect(proceed.disabled).toBe(false);
      fireEvent.click(proceed);
      expect(cart.getByRole("status").textContent).toContain(
        "платёж не отправляется",
      );
      fireEvent.click(cart.getByRole("button", { name: "Закрыть" }));
      expect(page.queryByRole("dialog")).toBeNull();
      fireEvent.click(form.getByRole("button", { name: "Открыть корзину" }));
      fireEvent.click(page.getByRole("button", { name: "Удалить" }));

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

test("a provider excluded by the account policy cannot be selected or paid", () => {
  const content = JSDOM.fragment(
    renderToStaticMarkup(
      <RbacModuleWidget
        variant="subject-me-ecommerce-module-deposit-find"
        language="en"
        allowedProviders={["stripe"]}
      />,
    ),
  );
  expect(content.querySelector("aside [role=status]")?.textContent).toContain(
    "No payment methods",
  );
  expect(content.querySelector("aside input[name=provider]")).toBeNull();
  expect(content.querySelector("aside button:enabled")).toBeNull();
});
