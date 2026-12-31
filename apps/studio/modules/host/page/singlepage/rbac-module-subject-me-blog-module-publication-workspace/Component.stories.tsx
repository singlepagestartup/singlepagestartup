import { workspaceParameters } from "../shared/workspaceStory";
import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-blog-module-publication-workspace",
  title:
    "Modules/Host/Page/Singlepage/rbac-module-subject-me-blog-module-publication-workspace",
  component: Model,
  tags: ["autodocs"],
  parameters: workspaceParameters(
    "rbac-module-subject-me-blog-module-publication-workspace",
  ),
  args: { variant: "rbac-module-subject-me-blog-module-publication-workspace" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Model>,
    { variant: "rbac-module-subject-me-blog-module-publication-workspace" }
  >
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const LongValues: Story = { args: { longValues: true } };
export const Profile: Story = { args: { screen: "profile" } };
export const NewArticle: Story = { args: { screen: "new" } };
export const EditArticle: Story = { args: { screen: "edit" } };
export const PaidArticle: Story = {
  args: { screen: "edit", articleId: "design" },
};
export const Products: Story = { args: { screen: "products" } };
export const Guest: Story = { args: { access: "guest" } };
export const NoProfile: Story = { args: { access: "no-profile" } };
export const AccessDenied: Story = {
  args: { screen: "edit", access: "denied" },
};
export const SaveError: Story = { args: { screen: "edit", saveError: true } };
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };

export const DraftToPublication: Story = {
  args: { empty: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.querySelector("main")!);
    const button = (name: string | RegExp) =>
      canvas.getByRole("button", { name });
    await userEvent.click(button("Новая статья"));
    const title = "Новый выпуск";
    await userEvent.type(
      await canvas.findByRole("textbox", { name: "Заголовок" }),
      title,
    );
    await userEvent.click(canvas.getByRole("radio", { name: "Черновик" }));
    await userEvent.click(button("Сохранить черновик"));
    await userEvent.click(button("Мои публикации"));
    await userEvent.click(button(/Новый выпуск.*Черновик/));
    await expect(
      await canvas.findByRole("textbox", { name: "Заголовок" }),
    ).toHaveValue(title);
    await userEvent.click(canvas.getByRole("radio", { name: "Опубликована" }));
    await userEvent.click(button("Опубликовать статью"));
    await expect(await canvas.findByRole("alert")).toBeVisible();
    const text = await canvas.findByRole("textbox", {
      name: "Текст статьи",
    });
    await userEvent.click(text);
    await userEvent.keyboard("Первый абзац.");
    await userEvent.click(button("Опубликовать статью"));
    await userEvent.click(button("Мои публикации"));
    await expect(button(/Новый выпуск.*Опубликована/)).toBeVisible();
  },
};

export const ConfirmDeletion: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.querySelector("main")!);
    const page = within(canvasElement.ownerDocument.body);
    const name = "Удалить статью · Дизайн-система в работе";
    const trigger = canvas.getByRole("button", { name });
    await userEvent.click(trigger);
    const dialog = within(await page.findByRole("alertdialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Отмена" }));
    await expect(trigger).toBeVisible();
    await userEvent.click(trigger);
    const confirmation = within(await page.findByRole("alertdialog"));
    await userEvent.click(
      confirmation.getByRole("button", { name: "Удалить статью" }),
    );
    await expect(canvas.queryByRole("button", { name })).toBeNull();
    await expect(
      canvas.getByRole("button", {
        name: /Редакционный календарь.*Опубликована/,
      }),
    ).toBeVisible();
  },
};
