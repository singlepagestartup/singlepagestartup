import type { Meta, StoryObj } from "@storybook/react";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
const meta = {
  id: "modules-website-builder-models-widget-singlepage-content-wallet-accounts",
  title: "Modules/Website-Builder/Widget/Singlepage/content-wallet-accounts",
  component: Widget,
  args: {
    variant: "content-wallet-accounts",
    balance: "1 250,00 ₽",
    currencies: "Российский рубль",
    activity: "Пока нет операций",
    offers: "Нет предложений",
  },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <main>
        <Story />
      </main>
    ),
  ],
} satisfies Meta<
  Extract<ComponentProps<typeof Widget>, { variant: "content-wallet-accounts" }>
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
