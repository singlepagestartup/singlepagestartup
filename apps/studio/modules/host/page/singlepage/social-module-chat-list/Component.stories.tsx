import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-social-module-chat-list",
  title: "Modules/Host/Page/Singlepage/Social/Chat/List",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: { language: "en", variant: "social-module-chat-list" },
} satisfies Meta<
  Extract<ComponentProps<typeof Model>, { variant: "social-module-chat-list" }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Conversation: Story = { args: { conversation: true } };
export const WithMessages: Story = {
  args: { populated: true, conversation: true },
};
export const AccessDenied: Story = {
  args: { conversation: true, denied: true },
};
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };

export const SearchAndOpen: Story = {
  args: { populated: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.querySelector("main")!);
    const input = await canvas.findByRole("searchbox", {
      name: "Search chats",
    });
    await userEvent.type(input, "unknown");
    await userEvent.click(canvas.getByRole("button", { name: "Clear search" }));
    await expect(input).toHaveValue("");
    await userEvent.type(input, "Engin");
    const row = canvas.getByRole("button", { name: /Engineering/ });
    await userEvent.click(row);
    await expect(
      await canvas.findByRole("heading", { name: "Engineering" }),
    ).toBeVisible();
    const back = canvas.queryByRole("button", { name: "Back to chats" });
    if (back && back.getClientRects().length > 0) {
      await userEvent.click(back);
      const selected = await canvas.findByRole("button", {
        name: /Engineering/,
      });
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      await expect(selected).toBeVisible();
    }
  },
};
