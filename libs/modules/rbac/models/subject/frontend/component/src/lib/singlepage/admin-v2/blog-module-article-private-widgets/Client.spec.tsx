/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { UseFormReturn } from "react-hook-form";
import { Client } from "./client";
import { variant } from "./interface";

const mockSettings = jest.fn(),
  mockChange = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    blogArticlePrivateWidgetSettings: (props: unknown) => mockSettings(props),
    changeBlogArticlePrivateWidgets: (props: unknown) => mockChange(props),
  },
}));
jest.mock("@sps/rbac/models/role/frontend/component", () => ({
  Component: ({ form }: { form: UseFormReturn<{ roleId: string }> }) => (
    <select aria-label="Role" {...form.register("roleId")}>
      <option value="">Select</option>
      <option value="reader">Reader</option>
    </select>
  ),
}));
jest.mock("@sps/ui-adapter", () => ({
  FormField: ({
    form,
    name,
    label,
  }: {
    form: UseFormReturn;
    name: string;
    label: string;
  }) => <input aria-label={label} {...form.register(name)} />,
}));
const props = {
  variant,
  isServer: false,
  language: "en",
  blogModuleArticleId: "article",
} as const;
const data = {
  widgets: [
    {
      placement: { id: "link", orderIndex: 3 },
      widget: {
        title: { en: "Paid content", ru: "Текст" },
        description: { en: "Body", ru: "Описание" },
      },
    },
  ],
  roles: [{ id: "one", title: "Existing" }],
};
beforeEach(() => {
  mockSettings.mockReset().mockReturnValue({ data, isPending: false });
  mockChange.mockReset().mockResolvedValue(data);
});
it("adds a private block and grants access to the selected role without submitting the article", async () => {
  const submit = jest.fn((e) => e.preventDefault());
  render(
    <form onSubmit={submit}>
      <Client {...props} />
    </form>,
  );
  expect(mockSettings).toHaveBeenCalledWith({ articleId: "article" });
  fireEvent.click(screen.getByText("New private block"));
  expect(
    (screen.getByText("Create and grant access") as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "reader" },
  });
  fireEvent.change(screen.getByLabelText("Private text"), {
    target: { value: "A private paragraph" },
  });
  fireEvent.click(screen.getByText("Create and grant access"));
  await waitFor(() =>
    expect(mockChange).toHaveBeenCalledWith({
      articleId: "article",
      data: {
        action: "create",
        orderIndex: 4,
        roleId: "reader",
        title: {},
        description: { en: "A private paragraph" },
      },
    }),
  );
  expect(submit).not.toHaveBeenCalled();
});
it("preserves other translations when editing the current one", async () => {
  render(<Client {...props} />);
  fireEvent.click(screen.getByText("Edit"));
  fireEvent.change(screen.getByLabelText("Private text"), {
    target: { value: "New body" },
  });
  fireEvent.click(screen.getByText("Save changes"));
  await waitFor(() =>
    expect(mockChange).toHaveBeenCalledWith({
      articleId: "article",
      data: {
        action: "update",
        placementId: "link",
        orderIndex: 3,
        title: { en: "Paid content", ru: "Текст" },
        description: { en: "New body", ru: "Описание" },
      },
    }),
  );
});
it("manages existing roles and hides cached content after denial", async () => {
  const view = render(<Client {...props} />);
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "reader" },
  });
  fireEvent.click(screen.getByText("Grant access"));
  await waitFor(() =>
    expect(mockChange).toHaveBeenCalledWith({
      articleId: "article",
      data: { action: "grant", roleId: "reader" },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Revoke — Existing" }));
  await waitFor(() =>
    expect(mockChange).toHaveBeenCalledWith({
      articleId: "article",
      data: { action: "revoke", roleId: "one" },
    }),
  );
  mockSettings.mockReturnValue({
    data,
    isPending: false,
    error: { status: 403 },
  });
  view.rerender(<Client {...props} />);
  expect(screen.queryByText(/Paid content/)).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("Couldn’t load");
});
