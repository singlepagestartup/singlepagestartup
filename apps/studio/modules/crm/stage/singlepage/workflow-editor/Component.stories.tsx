import { Component as Stage } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { demoWorkflows } from "../../../shared/demo-workflows";
import { useState } from "react";
const stages = demoWorkflows.workflows[0].stages;
const meta = {
  id: "modules-crm-models-stage-singlepage-workflow-editor",
  title: "Modules/CRM/Stage/Singlepage/Workflow/Editor",
  component: Stage,
  args: {
    variant: "workflow-editor",
    stage: stages[0],
    stages,
    people: demoWorkflows.people,
    language: "ru",
    newEmployeeHref:
      "/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace--employee-create",
    onChange: () => {},
  },
  render: function Example(args) {
    const [stage, setStage] = useState(args.stage);
    return (
      <Stage
        {...args}
        stage={stage}
        onChange={(change) => setStage({ ...stage, ...change })}
      />
    );
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Stage>, { variant: "workflow-editor" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
