import { Component as Cart } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { cartPurchaseScenarios, type CartPurchaseScenario } from "../../shared";

import { defaultCartDrawerDefaultProps } from "./Component";

const meta = {
  id: "modules-ecommerce-models-cart-singlepage-cart-drawer-default",
  title: "Modules/Ecommerce/Cart/Singlepage/Drawer",
  component: Cart,
  parameters: {
    layout: "fullscreen",
  },
  args: { ...defaultCartDrawerDefaultProps, variant: "drawer-default" },
  argTypes: {
    purchaseScenario: {
      control: "select",
      options: Object.keys(cartPurchaseScenarios),
    },
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Cart>, { variant: "drawer-default" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  name: "Empty",
  args: {
    items: [],
  },
};

function purchase(scenario: CartPurchaseScenario): Story {
  return { args: { purchaseScenario: scenario } };
}

async function openComparison(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(
    canvas.getAllByRole("button", { name: "Compare sellers" })[0],
  );
  const dialog = within(
    await canvas.findByRole("dialog", { name: "Seller comparison" }),
  );
  return { canvas, dialog };
}

export const Delivery: Story = {
  ...purchase("wardrobe-city"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(/8\s000 ₽/);
    await userEvent.selectOptions(
      canvas.getByLabelText("Address, order 1"),
      "region",
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(/9\s000 ₽/);
    await userEvent.selectOptions(
      canvas.getByLabelText("Address, order 1"),
      "city",
    );
  },
};

export const Assembly: Story = {
  ...purchase("two-one-assembly"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /13\s000 ₽/,
    );
    await userEvent.selectOptions(
      canvas.getByLabelText("Assembly quantity, order 1"),
      "2",
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /15\s000 ₽/,
    );
    await userEvent.selectOptions(
      canvas.getByLabelText("Assembly quantity, order 1"),
      "1",
    );
  },
};

export const SellerComparison: Story = {
  ...purchase("seller-comparison"),
  play: async ({ canvasElement }) => {
    const { canvas, dialog } = await openComparison(canvasElement);
    await userEvent.click(
      dialog.getByRole("button", { name: "Keep current seller" }),
    );
    await expect(canvas.getByTestId("order-a-breakdown")).toHaveTextContent(
      /8\s000 ₽/,
    );
    await expect(canvas.getByTestId("order-b-breakdown")).toHaveTextContent(
      /7\s000 ₽/,
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /15\s000 ₽/,
    );
    const comparison = await openComparison(canvasElement);
    await userEvent.click(
      comparison.dialog.getByRole("button", { name: "Choose this seller" }),
    );
    await expect(canvas.getByTestId("order-a-breakdown")).toHaveTextContent(
      /7\s400 ₽/,
    );
    await expect(canvas.getByTestId("order-b-breakdown")).toHaveTextContent(
      /7\s000 ₽/,
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /14\s400 ₽/,
    );
  },
};

export const TariffChanged: Story = {
  ...purchase("tariff-changed"),

  play: async ({ canvasElement }) => {
    const { canvas, dialog } = await openComparison(canvasElement);
    await userEvent.click(
      dialog.getByRole("button", { name: "Choose this seller" }),
    );
    await expect(dialog.getByRole("alert")).toHaveTextContent(
      /7 600 ₽ instead of 7 400 ₽/,
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /15\s000 ₽/,
    );
    await userEvent.click(
      dialog.getByRole("button", { name: "Confirm new total" }),
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /14\s600 ₽/,
    );
  },
};

export const SoldOut: Story = {
  ...purchase("sold-out"),
  play: async ({ canvasElement }) => {
    const { canvas, dialog } = await openComparison(canvasElement);
    await userEvent.click(
      dialog.getByRole("button", { name: "Choose this seller" }),
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(/7\s400 ₽/);
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeEnabled();
  },
};

export const StockShortage: Story = {
  ...purchase("stock-shortage"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeDisabled();
    await userEvent.selectOptions(
      canvas.getByLabelText("Quantity, order 1"),
      "1",
    );
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(/8\s000 ₽/);
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeEnabled();
  },
};

export const CurrencyUnavailable: Story = {
  ...purchase("currency-unavailable"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeDisabled();
    await userEvent.selectOptions(
      canvas.getByLabelText("Currency, order 1"),
      "RUB",
    );
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeEnabled();
  },
};

export const MixedCurrencies: Story = {
  ...purchase("mixed-currencies"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("total-RUB")).toHaveTextContent(
      /11\s000 ₽/,
    );
    await expect(canvas.getByTestId("total-USD")).toHaveTextContent("20 USD");
    await userEvent.click(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    );
    await expect(
      canvas.getByRole("region", { name: "Review invoices" }),
    ).toBeVisible();
  },
};

export const DistanceTariff: Story = {
  ...purchase("distance-tariff"),
};

export const ElectronicDelivery: Story = {
  ...purchase("electronic-delivery"),
};

export const Subscription: Story = {
  ...purchase("subscription"),
};

export const IncompleteSelection: Story = {
  ...purchase("incomplete-selection"),
};

export const RequiredDelivery: Story = {
  ...purchase("required-delivery"),
};

export const QuoteError: Story = {
  ...purchase("quote-error"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Retry quote" }));
    await expect(canvas.getByTestId("order-a")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(canvas.getByTestId("order-b")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(
      canvas.findByText("Quote updated. Other orders are unchanged."),
    ).resolves.toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "Proceed to checkout" }),
    ).toBeEnabled();
  },
};
