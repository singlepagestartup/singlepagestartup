import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-page-singlepage-ecommerce-module-product-slug",
  title: "Modules/Host/Page/Singlepage/ecommerce-module-product-slug",
  component: Page,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    variant: "ecommerce-module-product-slug",
    language: "ru",
    productSlug: "framework-business-brief",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "ecommerce-module-product-slug" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "Default",
};
export const English: Story = { args: { language: "en" } };
export const WithImage: Story = { args: { withImage: true } };
export const Landing: Story = { args: { productSlug: "framework-landing" } };
export const Startup: Story = { args: { productSlug: "framework-startup" } };
export const Deposit: Story = { args: { productSlug: "wallet-rub-deposit" } };
export const WebsiteDevelopment: Story = {
  args: { productSlug: "website-development", language: "en" },
};
export const NotFound: Story = { args: { productSlug: "missing-product" } };

export const OfferAnalysis: Story = {
  args: { productSlug: "framework-offer-analysis" },
};
