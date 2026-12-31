import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-framework-module-find",
  title: "Modules/Host/Page/Singlepage/Framework/Module/Find",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: { variant: "framework-module-find", showFilters: false },
  argTypes: { showFilters: { name: "Show filters", control: "boolean" } },
} satisfies Meta<
  Extract<ComponentProps<typeof Model>, { variant: "framework-module-find" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
