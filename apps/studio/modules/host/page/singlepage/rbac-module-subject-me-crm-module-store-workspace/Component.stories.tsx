import { workspaceParameters } from "../shared/workspaceStory";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title:
    "Modules/Host/Page/Singlepage/rbac-module-subject-me-crm-module-store-workspace",
  component: Page,
  tags: ["autodocs"],
  parameters: workspaceParameters(
    "rbac-module-subject-me-crm-module-store-workspace",
  ),
  args: { variant: "rbac-module-subject-me-crm-module-store-workspace" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-crm-module-store-workspace" }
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
