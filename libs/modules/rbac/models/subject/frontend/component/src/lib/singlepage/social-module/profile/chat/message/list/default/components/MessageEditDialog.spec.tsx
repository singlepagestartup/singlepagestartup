/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import type { MessageEditFormValues } from "../schemas";
import { MessageEditDialog } from "./MessageEditDialog";

jest.mock("@uiw/react-md-editor", () => {
  throw new Error("Editor chunk unavailable");
});

it("keeps message editing and Escape available when the editor chunk fails", async () => {
  const onSubmit = jest.fn();
  const onOpenChange = jest.fn();

  function TestDialog() {
    const form = useForm<MessageEditFormValues>({
      defaultValues: { description: "Исходный текст" },
    });
    return (
      <MessageEditDialog
        form={form}
        isOpen
        isUpdating={false}
        language="ru"
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
      />
    );
  }

  render(<TestDialog />);

  const textarea = await screen.findByRole<HTMLTextAreaElement>("textbox", {
    name: "Текст сообщения",
  });
  expect(screen.getByText(/Редактор не загрузился/)).toBeTruthy();
  expect(textarea.value).toBe("Исходный текст");
  fireEvent.change(textarea, { target: { value: "Изменённый текст" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

  await waitFor(() => {
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      description: "Изменённый текст",
    });
  });
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
