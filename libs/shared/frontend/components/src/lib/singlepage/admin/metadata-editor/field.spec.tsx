/** @jest-environment jsdom */
/** Given existing JSON sections, invalid editing must block submission without losing them. */
import { TextEncoder } from "node:util";
Object.assign(globalThis, { TextEncoder });
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  entityMetadataSchema,
  metadataSchema,
} from "@sps/shared-utils/metadata";
import { MetadataField } from "./field";
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "en" },
    languages: [
      { code: "ru", title: "Russian" },
      { code: "en", title: "English" },
    ],
  },
}));
const save = jest.fn();
beforeEach(() => save.mockClear());

function Form({ showSeo = true }: { showSeo?: boolean }) {
  const schema = showSeo ? entityMetadataSchema : metadataSchema;
  const form = useForm({
    resolver: zodResolver(z.object({ metadata: schema })),
    defaultValues: {
      metadata: {
        campaign: { name: "keep" },
        seo: { title: { en: "Original" } },
      },
    },
  });
  return (
    <form onSubmit={form.handleSubmit(save)}>
      <MetadataField form={form} showSeo={showSeo} />
      <button>Save</button>
    </form>
  );
}
it("preserves adjacent sections when recovering from invalid JSON through the title field", async () => {
  render(<Form />);
  fireEvent.change(screen.getByLabelText("Metadata JSON"), {
    target: { value: "{" },
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(save).not.toHaveBeenCalled();
  const titles = within(screen.getByRole("group", { name: "Title" }));
  fireEvent.change(titles.getByLabelText("Russian"), {
    target: { value: "Заголовок" },
  });
  fireEvent.change(titles.getByLabelText("English"), {
    target: { value: "Updated" },
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(save).toHaveBeenCalled());
  expect(save.mock.calls[0][0].metadata).toEqual({
    campaign: { name: "keep" },
    seo: { title: { en: "Updated", ru: "Заголовок" } },
  });
});

it("edits general metadata without rendering a record SEO editor", async () => {
  render(<Form showSeo={false} />);
  expect(screen.queryByText("SEO metadata")).toBeNull();
  expect(screen.queryByRole("group", { name: "Title" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Metadata JSON"), {
    target: { value: "{" },
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(save).not.toHaveBeenCalled();

  const value = {
    campaign: { name: "updated" },
    seo: { legacy: "preserved as JSON" },
  };
  fireEvent.change(screen.getByLabelText("Metadata JSON"), {
    target: { value: JSON.stringify(value) },
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(save).toHaveBeenCalled());
  expect(save.mock.calls[0][0].metadata).toEqual(value);
});
