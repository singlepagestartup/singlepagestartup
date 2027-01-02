import { Component as Chat } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-social-models-chat-singlepage-chat-overview-default",
  title: "Modules/Social/Chat/Singlepage/Overview",
  component: Chat,
  parameters: {
    layout: "fullscreen",
  },
  args: { variant: "chat-overview-default" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Chat>,
    { variant: "chat-overview-default" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
