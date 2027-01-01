import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-page-singlepage-ecommerce-module-product-slug",
  title: "Modules/Host/Page/Singlepage/Ecommerce/Product/Overview",
  component: Page,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    variant: "ecommerce-module-product-slug",
    productSlug: "stoneware-mug",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "ecommerce-module-product-slug" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "Default Physical Product" };
export const Service: Story = {
  name: "Default Service",
  args: { productSlug: "website-development" },
};
export const Deposit: Story = {
  name: "Default Deposit",
  args: { productSlug: "wallet-rub-deposit", language: "en", state: "ready" },
};
