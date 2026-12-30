import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
import { companies } from "./fixture";
import { demoWorkflows } from "../../../../crm/shared/demo-workflows";

const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-crm-module-store-workspace",
  title: "Modules/RBAC/Widget/Singlepage/subject-me-crm-module-store-workspace",
  component: Widget,
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Компании и рабочая область. [Открыть на сайте](/ru/crm/workspace).",
      },
    },
  },
  args: {
    variant: "subject-me-crm-module-store-workspace",
    companies,
    workflows: demoWorkflows,
  },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Widget>,
    { variant: "subject-me-crm-module-store-workspace" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const Empty: Story = { args: { companies: [] } };
