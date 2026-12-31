import { workspaceParameters } from "../shared/workspaceStory";
import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-settings",
  title: "Modules/Host/Page/Singlepage/rbac-module-subject-me-settings",
  component: Model,
  tags: ["autodocs"],
  parameters: workspaceParameters("rbac-module-subject-me-settings"),
  args: { variant: "rbac-module-subject-me-settings" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Model>,
    { variant: "rbac-module-subject-me-settings" }
  >
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const SignInMethods: Story = { args: { initialSection: "sign-in" } };
export const Purchases: Story = { args: { initialSection: "purchases" } };
export const Privacy: Story = { args: { initialSection: "data" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };

export const SaveProfile: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.querySelector("main")!);
    const field = await canvas.findByRole("textbox", { name: "Имя" });
    await userEvent.clear(field);
    await userEvent.type(field, "Алекс");
    await userEvent.click(
      canvas.getByRole("button", { name: "Сохранить профиль" }),
    );
    await expect(await canvas.findByText("Профиль сохранён.")).toBeVisible();
    await userEvent.click(
      canvas.getByRole("button", { name: "Открыть профиль" }),
    );
    await expect(
      await canvas.findByRole("heading", { name: "Алекс" }),
    ).toBeVisible();
  },
};
