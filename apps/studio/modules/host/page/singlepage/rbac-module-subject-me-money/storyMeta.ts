import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

// Storybook reads each folder's literal title. The shared ID and distinct
// export names preserve deep links when the folders change.
export const moneyMeta = {
  component: Page,
  parameters: { layout: "fullscreen" },
  argTypes: {
    walletId: { control: "text", type: "string" },
    transactionId: { control: "text", type: "string" },
  },
  args: { language: "en", variant: "rbac-module-subject-me-money" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-money" }
  >
>;
export type MoneyStory = StoryObj<typeof moneyMeta>;
