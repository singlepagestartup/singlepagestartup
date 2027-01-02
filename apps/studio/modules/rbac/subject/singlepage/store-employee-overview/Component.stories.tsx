import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-rbac-models-subject-singlepage-store-employee-overview",
  title: "Modules/RBAC/Subject/Singlepage/Store/Employee/Overview",
  component: Subject,
  args: {
    variant: "store-employee-overview",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
    update: preview.update,
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "store-employee-overview" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Agent: Story = { args: { id: "studio-assistant" } };
