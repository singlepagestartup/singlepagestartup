import { fn } from "storybook/test";
import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
const meta = {
  id: "modules-website-builder-models-widget-singlepage-store-editor",
  title: "Modules/Website-Builder/Widget/Singlepage/Store/Editor",
  component: Widget,
  args: {
    variant: "store-editor",
    value: [
      {
        id: "intro",
        type: "content-rich",
        title: "Studio",
        body: "Printed illustrations",
      },
    ],
    en: true,
    onChange: fn(),
  },
  render: function Example(args) {
    const [value, setValue] = useState(args.value);
    return <Widget {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "store-editor" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { value: [] } };
