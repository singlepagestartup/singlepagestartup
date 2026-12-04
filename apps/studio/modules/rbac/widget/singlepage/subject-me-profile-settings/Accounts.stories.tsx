import type { Meta, StoryObj } from "@storybook/react";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
const meta = {
  title:
    "Modules/RBAC/Widget/Singlepage/subject-me-profile-settings/Счета и валюты",
  id: "modules-rbac-models-widget-singlepage-subject-me-wallets-preview",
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
export const Overview: StoryObj<typeof meta> = { name: "Обзор счёта" };
