import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Subject } from "../../../..";

const meta = {
  id: "modules-rbac-models-subject-singlepage-ecommerce-module-order-create-default",
  title: "Modules/RBAC/Subject/Singlepage/Ecommerce/Order/Create",
  component: Subject,
  parameters: { layout: "padded" },
  args: { variant: "ecommerce-module-order-create-default", language: "en" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "ecommerce-module-order-create-default" }
  >
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
