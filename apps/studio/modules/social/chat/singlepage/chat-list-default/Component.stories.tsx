import { Component as Chat } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-social-models-chat-singlepage-chat-list-default",
  title: "Modules/Social/Chat/Singlepage/List",
  component: Chat,
  parameters: {
    layout: "fullscreen",
  },
  args: { variant: "chat-list-default" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Chat>, { variant: "chat-list-default" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
