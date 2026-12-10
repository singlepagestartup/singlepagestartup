import type { Meta, StoryObj } from "@storybook/react";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
const meta = {
  title: "Modules/RBAC/Widget/Singlepage/subject-me-wallet-accounts",
  id: "modules-rbac-models-widget-singlepage-subject-me-wallet-accounts",
  component: Widget,
  args: { variant: "subject-me-wallet-accounts" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Widget>,
    { variant: "subject-me-wallet-accounts" }
  >
>;

export default meta;
export const Default: StoryObj<typeof meta> = { name: "Обзор счёта" };

export const BidOnly: StoryObj<typeof meta> = {
  name: "Банк покупает только USD",
  args: { scenario: "bid-only" },
};
export const LostResponse: StoryObj<typeof meta> = {
  name: "Потерянный ответ на подтверждение",
  args: { scenario: "lost-response" },
};
