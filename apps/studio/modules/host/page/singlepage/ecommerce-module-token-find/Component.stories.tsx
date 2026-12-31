import { workspaceParameters } from "../shared/workspaceStory";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-ecommerce-module-token-find",
  title: "Modules/Host/Page/Singlepage/ecommerce-module-token-find",
  component: Page,
  tags: ["autodocs"],
  parameters: workspaceParameters("ecommerce-module-token-find"),
  args: { variant: "ecommerce-module-token-find" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "ecommerce-module-token-find" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
export const LongValues: Story = { args: { longValues: true } };

export const MultipleOffers: Story = { args: { multipleOffers: true } };
export const NoAccount: Story = { args: { unavailable: true } };
