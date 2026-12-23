import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-page-singlepage-admin-settings",
  title: "Modules/Host/Page/Singlepage/admin-settings",
  component: Page,
  parameters: {
    layout: "fullscreen",
  },
  args: { variant: "admin-settings" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Page>, { variant: "admin-settings" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "default",
};

export const Running: Story = {
  args: { scanState: "running" },
};

export const FailedRussian: Story = {
  args: { scanState: "failed", language: "ru" },
};

export const Baseline: Story = {
  args: { scanState: "baseline" },
};

export const Logs: Story = { args: { logState: "events" } };
export const LogsEmpty: Story = { args: { logState: "empty" } };
export const LogsUnavailable: Story = { args: { logState: "unavailable" } };
export const ExpiredEvent: Story = { args: { logState: "expired" } };
