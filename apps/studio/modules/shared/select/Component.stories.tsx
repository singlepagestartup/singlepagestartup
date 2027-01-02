import { useArgs } from "storybook/preview-api";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Choice, Relations } from "./Choice";
const options = [
  ["physical", "Товар"],
  ["service", "Услуга"],
  ["delivery", "Доставка"],
  ["exchange", "Обмен валюты"],
] as const;
const meta = {
  id: "shared-select",
  title: "Modules/Shared/Select",
  component: Choice,
  parameters: { layout: "centered" },
  args: { label: "Предложение", value: "service", options, onChange: () => {} },
  render: (args) => {
    const [, updateArgs] = useArgs<typeof args>();
    return (
      <div className="w-72">
        <Choice {...args} onChange={(value) => updateArgs({ value })} />
      </div>
    );
  },
} satisfies Meta<typeof Choice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Search: Story = { args: { search: true } };
export const Multiple: Story = {
  args: { label: "Предложения" },
  render: (args) => {
    const [ids, set] = useState(["service"]);
    return (
      <div className="w-72">
        <Relations
          en={!!args.en}
          label={args.label}
          value={ids}
          options={args.options}
          onChange={set}
        />
      </div>
    );
  },
};
