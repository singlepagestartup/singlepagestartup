import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import type { Meta, StoryObj } from "@storybook/react";
import { Component as Widget } from "../..";

const meta = {
  id: "modules-ecommerce-models-widget-singlepage-deposit-find",
  title: "Modules/Ecommerce/Widget/Singlepage/Deposit/Find",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "deposit-find",
    purchase: (
      <RbacModuleSubject
        variant="ecommerce-module-order-create-default"
        language="en"
      />
    ),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "deposit-find" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
