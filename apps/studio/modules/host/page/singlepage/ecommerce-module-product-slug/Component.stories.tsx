import { Component as Page } from "../..";
import { DepositComposition } from "./DepositComposition";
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
    language: "en",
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
type DepositArgs = Extract<
  React.ComponentProps<typeof Page>,
  { variant: "ecommerce-module-product-slug" }
> & { showComposition?: boolean };
export const Deposit: StoryObj<DepositArgs> = {
  argTypes: {
    showComposition: { name: "Show composition", control: "boolean" },
  },
  render: ({ showComposition, ...page }) => (
    <DepositComposition show={showComposition}>
      <Page {...page} variant="ecommerce-module-product-slug" />
    </DepositComposition>
  ),
  name: "Default Deposit",
  args: {
    productSlug: "wallet-rub-deposit",
    language: "en",
    state: "ready",
    variant: "ecommerce-module-product-slug",
    showComposition: false,
    unavailable: false,
    empty: false,
    longValues: false,
  },
};
