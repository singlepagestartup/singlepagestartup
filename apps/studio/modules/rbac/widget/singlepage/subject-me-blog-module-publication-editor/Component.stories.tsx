import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { Component as Widget } from "../..";
import type { ComponentProps } from "react";
import type { variant } from "./interface";

const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-blog-module-publication-editor",
  title:
    "Modules/RBAC/Widget/Singlepage/subject-me-blog-module-publication-editor",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: { variant: "subject-me-blog-module-publication-editor" },
} satisfies Meta<
  Extract<ComponentProps<typeof Widget>, { variant: typeof variant }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: "default" };
export const Empty: Story = { args: { empty: true } };

export const PhotoInsertion: Story = {
  args: { empty: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole("textbox", {
      name: "Начните писать…",
    });

    await userEvent.click(
      canvas.getByRole("button", { name: "Вставить блок" }),
    );
    await expect(
      await page.findByRole("option", { name: "Фото" }),
    ).toBeVisible();
    await userEvent.keyboard("{Escape}");

    const paragraph = editor.querySelector("p")!;
    const { left, top } = paragraph.getBoundingClientRect();
    fireEvent.contextMenu(paragraph, { clientX: left + 2, clientY: top + 2 });
    await expect(
      await page.findByRole("option", { name: "Фото" }),
    ).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(editor);
    await userEvent.keyboard("/");
    const search = await page.findByRole("combobox", { name: "Найти блок" });
    await userEvent.type(search, "фото");
    await userEvent.keyboard("{Enter}");
    const png = atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+ZsAAAAASUVORK5CYII=",
    );
    await userEvent.upload(
      canvas.getByLabelText("Выбрать фото"),
      new File(
        [Uint8Array.from(png, (byte) => byte.charCodeAt(0))],
        "photo.png",
        {
          type: "image/png",
        },
      ),
    );
    const description = "Фото для статьи";
    await userEvent.type(
      await canvas.findByRole("textbox", { name: "Описание фото" }),
      description,
    );
    await userEvent.click(canvas.getByRole("button", { name: "Предпросмотр" }));
    await expect(
      await canvas.findByRole("img", { name: description }),
    ).toBeVisible();
  },
};

export const ArticleAccess: Story = {
  args: { empty: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const title = await canvas.findByRole("textbox", { name: "Заголовок" });
    const trigger = canvas.getByRole("button", { name: "Доступ к статье" });
    const top = title.getBoundingClientRect().top;
    await userEvent.click(trigger);
    const panel = await page.findByRole("dialog", { name: "Доступ к статье" });
    await expect(title.getBoundingClientRect().top).toBe(top);
    await userEvent.click(
      within(panel).getByRole("radio", { name: "Платное продолжение" }),
    );
    const products = within(panel).getByRole("button", {
      name: "Выбрать продукты",
    });
    await userEvent.click(products);
    await userEvent.click(
      await page.findByRole("option", { name: /Практика дизайна/ }),
    );
    await userEvent.click(
      page.getByRole("option", { name: /Абонемент студии/ }),
    );
    await userEvent.keyboard("{Escape}");
    await expect(
      within(panel).getAllByRole("button", { name: /Убрать/ }),
    ).toHaveLength(2);
    await expect(title.getBoundingClientRect().top).toBe(top);
    await userEvent.keyboard("{Escape}");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  },
};
