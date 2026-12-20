/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { insertSchema } from "@sps/file-storage/models/file/sdk/model";
import { prepareFormDataToSend } from "@sps/shared-utils";
import { AlternativeTextField } from "./AlternativeTextField";
import { SeoFields } from "./SeoFields";

jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    languages: [
      { code: "en", title: "English" },
      { code: "de", title: "German" },
    ],
    defaultLanguage: { code: "de" },
  },
}));

const originalResizeObserver = globalThis.ResizeObserver;
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

it("edits localized titles independently and preserves alternative text when saved", async () => {
  const submit = jest.fn();
  function Form() {
    const form = useForm<z.input<typeof insertSchema>>({
      defaultValues: {
        title: { de: "Bibliothek" },
        alt: { en: "A library", de: "" },
      },
    });
    return (
      <form onSubmit={form.handleSubmit(submit)}>
        <SeoFields control={form.control} />
        <button type="submit">Save</button>
      </form>
    );
  }
  render(<Form />);
  fireEvent.change(screen.getByRole("textbox", { name: "Title (English)" }), {
    target: { value: "Library" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][0]).toEqual({
    title: { de: "Bibliothek", en: "Library" },
    alt: { en: "A library", de: "" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Title (German)" }), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1][0].title).toEqual({ en: "Library" });
});

afterAll(() => {
  globalThis.ResizeObserver = originalResizeObserver;
});

it("keeps the original alt and distinguishes a blank translation from a decorative image", async () => {
  const submit = jest.fn();
  function Form() {
    const form = useForm<z.input<typeof insertSchema>>({
      defaultValues: { alt: { und: "Original text" } },
    });
    return (
      <form onSubmit={form.handleSubmit(submit)}>
        <AlternativeTextField control={form.control} />
        <button type="submit">Save</button>
      </form>
    );
  }

  render(<Form />);
  const english = screen.getByRole("textbox", { name: "English" });
  fireEvent.change(english, { target: { value: "A library" } });
  const decorative = screen.getByRole("checkbox", {
    name: "Decorative image (German)",
  });
  fireEvent.click(decorative);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][0].alt).toEqual({
    und: "Original text",
    en: "A library",
    de: "",
  });

  fireEvent.click(decorative);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1][0].alt).toEqual({
    und: "Original text",
    en: "A library",
  });

  fireEvent.change(english, { target: { value: "" } });
  fireEvent.change(
    screen.getByRole("textbox", { name: "Unspecified language" }),
    {
      target: { value: "" },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(3));
  const data = submit.mock.calls[2][0];
  expect(prepareFormDataToSend({ data }).get("data")).toBe('{"alt":{}}');
});
