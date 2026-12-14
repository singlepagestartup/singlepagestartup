/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Client } from "./client";
import { variant } from "./interface";

const mockList = jest.fn();
const mockDetail = jest.fn();
const mockUpdate = jest.fn();
const mockRefetch = jest.fn();

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    protectedWidgetAdminList: (params: unknown) => mockList(params),
    protectedWidgetAdminDetail: (params: unknown) => mockDetail(params),
    updateProtectedWidgetAdmin: (params: unknown) => mockUpdate(params),
  },
}));

jest.mock("@sps/ui-adapter", () => ({
  FormField: ({ name, label }: { name: string; label: string }) => {
    const { useFormContext } =
      jest.requireActual<typeof import("react-hook-form")>("react-hook-form");
    const { register } = useFormContext();
    return <input aria-label={label} {...register(name)} />;
  },
}));

const props = { variant, isServer: false, language: "en" } as const;
const widgetId = "311d05c8-bd38-4fdc-a001-07df10a87107";
const articleId = "854ca12e-8ee5-437d-b76f-697a356bd80b";
const data = {
  id: widgetId,
  title: { en: "Hidden text block", ru: "Закрытый блок" },
  description: { en: "Original text", ru: "Исходный текст" },
  updatedAt: "2026-12-14T20:45:00.000Z",
  placements: [{ id: "placement", articleId, orderIndex: 1 }],
};

function openEditor() {
  fireEvent.click(screen.getByRole("button", { name: /Open editor/ }));
}

beforeEach(() => {
  mockList.mockReset().mockReturnValue({ data: { items: [data], total: 25 } });
  mockDetail.mockReset().mockReturnValue({ data, refetch: mockRefetch });
  mockUpdate.mockReset();
  mockRefetch.mockReset();
});

it("loads detail on demand and uses one filter for pages and total", async () => {
  render(<Client {...props} />);
  expect(mockDetail).not.toHaveBeenCalled();
  expect(screen.getByText("25")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(mockList).toHaveBeenLastCalledWith({
    search: undefined,
    offset: 20,
    limit: 20,
  });

  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: ` ${widgetId} ` },
  });
  await waitFor(() =>
    expect(mockList).toHaveBeenLastCalledWith({
      search: widgetId,
      offset: 0,
      limit: 20,
    }),
  );

  openEditor();
  expect(mockDetail).toHaveBeenCalledWith({ widgetId });
  expect(screen.getByText(articleId)).toBeTruthy();
  expect(screen.getByText(data.updatedAt)).toBeTruthy();
});

it("submits both locales using the version opened and reloads a conflict on request", async () => {
  const view = render(<Client {...props} />);
  openEditor();

  fireEvent.change(screen.getByLabelText("Private text"), {
    target: { value: "Draft" },
  });
  const latest = {
    ...data,
    description: { en: "Text saved elsewhere", ru: "Исходный текст" },
    updatedAt: "2026-12-14T20:46:00.000Z",
    placements: [],
  };
  mockDetail.mockReturnValue({ data: latest, refetch: mockRefetch });
  mockRefetch.mockResolvedValue({ isSuccess: true, data: latest });
  mockUpdate.mockRejectedValueOnce({ status: 409 });
  view.rerender(<Client {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText(/The widget has a newer version/);

  expect(mockUpdate).toHaveBeenLastCalledWith({
    widgetId,
    data: {
      title: data.title,
      description: { ...data.description, en: "Draft" },
      expectedUpdatedAt: data.updatedAt,
    },
  });
  expect(screen.getByDisplayValue("Draft")).toBeTruthy();
  expect(mockRefetch).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Reload widget" }));
  await screen.findByDisplayValue("Text saved elsewhere");
  expect(
    screen.getByText("This widget is not placed in any article."),
  ).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "RU" }));
  fireEvent.change(screen.getByLabelText("Private text"), {
    target: { value: "Новый текст" },
  });
  const saved = {
    ...latest,
    description: { ...latest.description, ru: "Новый текст" },
    updatedAt: "2026-12-14T20:47:00.000Z",
  };
  mockUpdate.mockResolvedValueOnce(saved);
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Changes saved.");
  expect(mockUpdate).toHaveBeenLastCalledWith({
    widgetId,
    data: {
      title: saved.title,
      description: saved.description,
      expectedUpdatedAt: latest.updatedAt,
    },
  });
  expect(screen.getByText(saved.updatedAt)).toBeTruthy();

  mockDetail.mockReturnValue({ data: saved, refetch: mockRefetch });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  openEditor();
  fireEvent.click(screen.getByRole("button", { name: "RU" }));
  expect(screen.getByDisplayValue("Новый текст")).toBeTruthy();
});

it("hides stale protected data after access is denied", () => {
  const view = render(<Client {...props} />);
  openEditor();
  expect(screen.getByDisplayValue("Original text")).toBeTruthy();
  mockList.mockReturnValue({
    data: { items: [data], total: 25 },
    error: { status: 403 },
  });
  mockDetail.mockReturnValue({ data, error: { status: 403 } });
  view.rerender(<Client {...props} />);
  expect(screen.queryByDisplayValue("Original text")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(
    "Couldn’t load the protected widget.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByText("Hidden text block")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(
    "Couldn’t load the protected widgets.",
  );
});
