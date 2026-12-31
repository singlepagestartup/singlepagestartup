import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-framework-module-slug",
  title: "Modules/Host/Page/Singlepage/Framework/Module/Detail",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    variant: "framework-module-slug",
    moduleSlug: "rbac",
    interactiveGuide: false,
  },
  argTypes: {
    interactiveGuide: { name: "Interactive example", control: "boolean" },
  },
} satisfies Meta<
  Extract<ComponentProps<typeof Model>, { variant: "framework-module-slug" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Knowledge: Story = { args: { moduleSlug: "knowledge" } };
export const Missing: Story = { args: { moduleSlug: "missing" } };
export const Agent: Story = { args: { moduleSlug: "agent" } };
export const Analytic: Story = { args: { moduleSlug: "analytic" } };
export const Billing: Story = { args: { moduleSlug: "billing" } };
export const Blog: Story = { args: { moduleSlug: "blog" } };
export const Broadcast: Story = { args: { moduleSlug: "broadcast" } };
export const Crm: Story = { args: { moduleSlug: "crm" } };
export const Ecommerce: Story = { args: { moduleSlug: "ecommerce" } };
export const FileStorage: Story = { args: { moduleSlug: "file-storage" } };
export const Host: Story = { args: { moduleSlug: "host" } };
export const Notification: Story = { args: { moduleSlug: "notification" } };
export const Social: Story = { args: { moduleSlug: "social" } };
export const Startup: Story = { args: { moduleSlug: "startup" } };
export const WebsiteBuilder: Story = {
  args: { moduleSlug: "website-builder" },
};
