import { websiteArgs, websiteControls } from "../website/story";
import { Component as Layout } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-layout-singlepage-default",
  title: "Modules/Host/Layout/Singlepage/Default",
  component: Layout,
  parameters: { layout: "fullscreen" },
  args: { ...websiteArgs, variant: "default" },
  argTypes: websiteControls,
} satisfies Meta<
  Extract<React.ComponentProps<typeof Layout>, { variant: "default" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
