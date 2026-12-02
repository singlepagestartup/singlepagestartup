/** @jest-environment jsdom */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { ReadOnlyTable, type IReadOnlyTableQueryProps } from "./read-only";

jest.mock("@sps/shared-ui-shadcn", () => {
  return jest.requireActual("../test-utils/shadcn-mocks").adminV2ShadcnMocks;
});

const rows = Array.from({ length: 101 }, (_, index) => ({
  id: `record-${index}`,
}));
const scope = { column: "executionId", method: "eq", value: "execution" };
const orderBy = { and: [{ column: "createdAt", method: "desc" }] };
const useRecords = jest.fn(({ params }: IReadOnlyTableQueryProps) => ({
  status: "success" as const,
  data: rows.slice(params.offset, params.offset + params.limit),
}));

function renderTable() {
  return render(
    <ReadOnlyTable
      module="rbac"
      name="subjects-to-executions"
      type="relation"
      language="en"
      isServer={false}
      columns={[{ label: "ID", cell: (row) => row.id }]}
      apiProps={{ params: { filters: { and: [scope] }, orderBy } }}
      useRecords={useRecords}
    />,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  useRecords.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

it("keeps the relation filter and fixed ordering when searching short and complete IDs", () => {
  renderTable();

  const search = screen.getByPlaceholderText("Search entities...");
  fireEvent.change(search, { target: { value: "277056de" } });
  act(() => jest.advanceTimersByTime(300));

  expect(useRecords.mock.lastCall?.[0].params).toEqual({
    filters: {
      and: [scope, { column: "id", method: "ilike", value: "277056de" }],
    },
    orderBy,
    offset: 0,
    limit: 101,
  });

  const uuid = "277056de-476c-410f-a716-104788914b62";
  fireEvent.change(search, { target: { value: uuid } });
  act(() => jest.advanceTimersByTime(300));

  expect(useRecords.mock.lastCall?.[0].params.filters).toEqual({
    and: [scope, { column: "id", method: "eq", value: uuid }],
  });
});

it("uses the existing row and pagination controls without offering mutations or displaying the lookahead row", () => {
  renderTable();

  expect(screen.getByText("record-99")).toBeTruthy();
  expect(screen.queryByText("record-100")).toBeNull();
  expect(screen.queryByRole("button", { name: "Add new" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();

  const next = screen.getByRole<HTMLButtonElement>("button", {
    name: "Next page",
  });
  fireEvent.click(next);
  expect(useRecords.mock.lastCall?.[0].params.offset).toBe(100);
  expect(screen.getByText("record-100")).toBeTruthy();
  expect(screen.getByText("Page 2")).toBeTruthy();
  expect(next.disabled).toBe(true);
});
