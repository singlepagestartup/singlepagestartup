import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

import { defaultNavbarDefaultProps } from "./Component";

const meta = {
  id: "modules-website-builder-models-widget-singlepage-navbar-default",
  title: "Modules/Website-Builder/Widget/Singlepage/Navbar",
  component: Widget,
  parameters: {
    layout: "fullscreen",
  },
  args: { ...defaultNavbarDefaultProps, variant: "navbar-default" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "navbar-default" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithSlots: Story = {
  name: "with account and cart slots",
  args: {
    subjectAccount: <button type="button">Profile slot</button>,
    cartButton: <button type="button">Cart slot</button>,
  },
};
