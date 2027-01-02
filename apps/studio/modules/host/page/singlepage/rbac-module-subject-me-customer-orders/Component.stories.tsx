import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-customer-orders",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Customer/Orders",
  component: Page,
  argTypes: { orderId: { control: "text" }, language: { control: "text" } },
  parameters: { layout: "fullscreen" },
  args: { language: "en", variant: "rbac-module-subject-me-customer-orders" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-customer-orders" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };

export const Detail: Story = { name: "Overview", args: { view: "detail" } };
export const Subscription: Story = { args: { view: "subscription" } };
export const Paginated: Story = { args: { view: "paginated" } };
