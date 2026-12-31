import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-social-module-chat-list",
  title: "Modules/Host/Page/Singlepage/Social/Chat/List",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: { variant: "social-module-chat-list" },
} satisfies Meta<
  Extract<ComponentProps<typeof Model>, { variant: "social-module-chat-list" }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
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
    const input = await canvas.findByRole("searchbox", { name: "Поиск чатов" });
    await userEvent.type(input, "неизвестный");
    await userEvent.click(
      canvas.getByRole("button", { name: "Сбросить поиск" }),
    );
    await expect(input).toHaveValue("");
    await userEvent.type(input, "Разраб");
    const row = canvas.getByRole("button", { name: /Разработка/ });
    await userEvent.click(row);
    await expect(
      await canvas.findByRole("heading", { name: "Разработка" }),
    ).toBeVisible();
    const back = canvas.queryByRole("button", { name: "К списку чатов" });
    if (back && back.getClientRects().length > 0) {
      await userEvent.click(back);
      const selected = await canvas.findByRole("button", {
        name: /Разработка/,
      });
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      await expect(selected).toBeVisible();
    }
  },
};
