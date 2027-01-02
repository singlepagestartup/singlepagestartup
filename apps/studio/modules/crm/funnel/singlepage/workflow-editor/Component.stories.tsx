import type { Meta, StoryObj } from "@storybook/react";
import { Component as Funnel } from "../..";
import { demoWorkflows } from "../../../shared/demo-workflows";
import { newStage } from "../../../shared/workflows";

const workflow = demoWorkflows.workflows[0];

const meta = {
  id: "modules-crm-models-funnel-singlepage-workflow-editor",
  title: "Modules/CRM/Funnel/Singlepage/Workflow/Editor",
  component: Funnel,
  parameters: { layout: "padded" },
  args: {
    variant: "workflow-editor",
    initialWorkflow: workflow,
    people: demoWorkflows.people,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Funnel>, { variant: "workflow-editor" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NewWorkflow: Story = {
  args: {
    initialWorkflow: {
      id: "draft",
      shopId: "forma",
      title: "",
      applicability: "",
      goal: "",
      stages: [newStage("first-stage")],
    },
  },
};

export const WithoutEmployees: Story = {
  args: { ...NewWorkflow.args, people: [] },
};
