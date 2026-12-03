/** @jest-environment jsdom */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  api,
  useAdminRecords,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import type { IAdminRecord } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Component } from "./client";

jest.mock("@sps/shared-ui-shadcn", () => {
  return jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/test-utils/shadcn-mocks",
  ).adminV2ShadcnMocks;
});
jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/client", () => ({
  api: { delete: jest.fn(), find: jest.fn() },
  useAdminRecords: jest.fn(),
}));
jest.mock("../form", () => ({
  Component: ({ data }: { data?: { id: string } }) => (
    <p>{data ? `Editing ${data.id}` : "Creating association"}</p>
  ),
}));

const scopeId = "00000000-0000-4000-8000-000000000448";
const filters = {
  or: [
    { column: "subjectId", method: "eq", value: scopeId },
    { column: "ownerId", method: "eq", value: scopeId },
  ],
};
const login: IAdminRecord = {
  id: "login-relation",
  variant: "default",
  subjectId: scopeId,
  identityId: "login-identity",
  ownerId: null,
  storeId: null,
};
const provider: IAdminRecord = {
  id: "provider-relation",
  variant: "provider-connection",
  subjectId: "technical-subject",
  identityId: "provider-identity",
  ownerId: scopeId,
  storeId: "provider-store",
};
const adminRecords = useAdminRecords as jest.Mock;
const loginRecords = api.find as jest.Mock;
const mutateAsync = jest.fn().mockResolvedValue(undefined);
const mutate = jest.fn();

function renderTable() {
  return render(
    <Component
      language="en"
      isServer={false}
      variant="admin-v2-table"
      apiProps={{ params: { filters } }}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (api.delete as jest.Mock).mockReturnValue({ mutate, mutateAsync });
  loginRecords.mockReturnValue({ status: "pending" });
  adminRecords.mockReturnValue({ status: "success", data: [provider, login] });
});

it("uses one scoped page and only allows mutations on sign-in rows", async () => {
  renderTable();

  expect(adminRecords.mock.lastCall?.[0].params).toEqual({
    filters,
    offset: 0,
    limit: 101,
  });
  expect(loginRecords.mock.lastCall?.[0].reactQueryOptions.enabled).toBe(false);
  const providerRow = within(screen.getByText(provider.id).closest("article")!);
  expect(providerRow.getByText("provider-connection")).toBeTruthy();
  expect(providerRow.getByText("technical-subject")).toBeTruthy();
  expect(providerRow.getByText(scopeId)).toBeTruthy();
  expect(providerRow.queryByRole("button")).toBeNull();
  expect(providerRow.queryByRole("checkbox")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  expect(screen.getByText("Creating association")).toBeTruthy();
  const loginRow = within(screen.getByText(login.id).closest("article")!);
  fireEvent.click(loginRow.getByRole("button", { name: "Edit" }));
  expect(loginRow.getByText(`Editing ${login.id}`)).toBeTruthy();
  fireEvent.click(loginRow.getByRole("button", { name: "Delete" }));
  fireEvent.click(loginRow.getByTestId("alert-action"));
  expect(mutate.mock.calls).toEqual([[{ id: login.id }]]);

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: login.id }]]);
});

it("uses the ordinary relation endpoint when projection permission is denied", () => {
  adminRecords.mockReturnValue({
    status: "error",
    isError: true,
    error: { status: 403 },
    data: [provider],
  });
  loginRecords.mockReturnValue({ status: "success", data: [login] });

  renderTable();

  expect(loginRecords.mock.lastCall?.[0]).toMatchObject({
    params: { filters, offset: 0, limit: 101 },
    reactQueryOptions: { enabled: true },
  });
  expect(screen.queryByText(provider.id)).toBeNull();
  expect(screen.getByText(login.id)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
});

it("retains both Subject roles when filtering by variant", () => {
  jest.useFakeTimers();
  try {
    renderTable();

    fireEvent.change(screen.getAllByRole("combobox")[0], {
      target: { value: "variant" },
    });
    fireEvent.change(screen.getByPlaceholderText("Search entities..."), {
      target: { value: "provider-connection" },
    });
    act(() => jest.advanceTimersByTime(300));

    expect(adminRecords.mock.lastCall?.[0].params.filters).toEqual({
      ...filters,
      and: [
        { column: "variant", method: "ilike", value: "provider-connection" },
      ],
    });
  } finally {
    jest.useRealTimers();
  }
});
