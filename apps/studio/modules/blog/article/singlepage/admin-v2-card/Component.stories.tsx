import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Article } from "../../index";

import fixture from "../admin-v2-table/data.json";

const meta = {
  id: "modules-blog-models-article-singlepage-admin-v2-card",
  title: "Modules/Blog/Article/Singlepage/admin-v2-card",
  component: Article,
  args: { variant: "admin-v2-card", id: fixture.records[0].id },
  argTypes: { id: { control: "text" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Article>, { variant: "admin-v2-card" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

export const Deleted: Story = { args: { deleted: true } };
