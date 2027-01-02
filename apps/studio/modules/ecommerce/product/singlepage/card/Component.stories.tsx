import { Component as Product } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

import { defaultProductCardProps } from "./Component";
import { defaultProductOverviewDefaultProps } from "../overview-default/fixtures";

const { product, gallery } = defaultProductOverviewDefaultProps;
const [firstOffer, secondOffer] = product.offers!;
const physicalProduct = {
  ...product,
  media: gallery.map((image) => ({ ...image, id: image.id ?? image.src })),
  href: "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-product-slug--default",
};

const meta = {
  id: "modules-ecommerce-models-product-singlepage-card",
  title: "Modules/Ecommerce/Product/Singlepage/Card",
  component: Product,
  parameters: {
    layout: "padded",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-[440px] py-4">
        <Story />
      </div>
    ),
  ],
  args: {
    ...defaultProductCardProps,
    variant: "card",
    href: "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-product-slug--service",
    target: "_top",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Product>, { variant: "card" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { ...physicalProduct, badge: "Handmade", priceNote: undefined },
};

export const QuickCheckout: Story = {
  args: {
    initialCheckoutOpen: true,
    categories: [
      {
        id: "development",
        label: "Development",
        href: "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-category-slug--default",
      },
      {
        id: "design",
        label: "Design",
        href: "/?path=/story/modules-host-models-page-singlepage-ecommerce-module-category-slug--default",
      },
    ],
  },
};

export const Subscription: Story = {
  args: {
    id: "product-team-workspace",
    slug: "team-workspace",
    title: "Team workspace",
    category: "Software",
    badge: "Subscription",
    image:
      "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-work-in-motion-square.png",
    shortDescription:
      "A shared space for your team's projects and conversations.",
    attributes: [
      { id: "projects", label: "Projects", value: "Unlimited" },
      { id: "storage", label: "Storage", value: "100 GB per seat" },
      { id: "billing", label: "Billing", value: "Monthly, per seat" },
      { id: "access", label: "Access", value: "Web & mobile" },
    ],
    options: [],
    prices: [
      { id: "usd", code: "USD", symbol: "$", amount: 29, interval: "month" },
      { id: "eur", code: "EUR", symbol: "€", amount: 27, interval: "month" },
      { id: "rub", code: "RUB", symbol: "₽", amount: 2900, interval: "month" },
    ],
    priceNote: "Per seat, billed monthly.",
    quantityLabel: "Seats",
    maxQuantity: 50,
  },
};

export const Unavailable: Story = {
  args: { available: false, badge: "Unavailable" },
};

export const PaymentUnavailable: Story = {
  args: { paymentMethods: [], initialCheckoutOpen: true },
};

export const CartError: Story = {
  args: {
    onAddToCart: async () => {
      throw new Error("Demo cart failure");
    },
  },
};

export const SoldOutOffer: Story = {
  args: {
    ...Default.args,
    offers: [{ ...firstOffer, availableQuantity: 0 }, secondOffer],
  },
};

export const InvalidStock: Story = {
  args: {
    ...Default.args,
    offers: [
      {
        ...firstOffer,
        unavailableReason:
          "Cannot calculate: the seller’s stock value is invalid.",
      },
      secondOffer,
    ],
  },
};
