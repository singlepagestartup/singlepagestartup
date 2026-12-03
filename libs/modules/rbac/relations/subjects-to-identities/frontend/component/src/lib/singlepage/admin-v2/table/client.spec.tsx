/** @jest-environment jsdom */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  api,
  useAdminRecords,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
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
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    useProviderAssociationSettings: jest.fn(),
    changeProviderConnection: jest.fn(),
  },
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ variant, children, data }: any) =>
    variant === "authentication-me-default" ? (
      children({ authenticated: true, data: { id: "store-owner" } })
    ) : (
      <p>Subject {data.id}</p>
    ),
}));
jest.mock("@sps/rbac/models/identity/frontend/component", () => ({
  Component: ({ data }: { data: { id: string } }) => <p>Identity {data.id}</p>,
}));
jest.mock("../form/ProviderAssociationForm", () => ({
  ProviderAssociationForm: ({ id }: { id: string }) => <p>Configuring {id}</p>,
}));
jest.mock("../form", () => ({
  Component: ({
    data,
    subjectId,
    identityId,
  }: {
    data?: { id: string };
    subjectId?: string;
    identityId?: string;
  }) => (
    <>
      <p>{data ? `Editing ${data.id}` : "Creating association"}</p>
      <output aria-label="Initial subject">{subjectId}</output>
      <output aria-label="Initial identity">{identityId}</output>
    </>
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
const providerSettings = subjectApi.useProviderAssociationSettings as jest.Mock;
const changeProvider = subjectApi.changeProviderConnection as jest.Mock;

function renderTable(props: { subjectId?: string; identityId?: string } = {}) {
  return render(
    <Component
      language="en"
      isServer={false}
      variant="admin-v2-table"
      apiProps={{ params: { filters } }}
      {...props}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (api.delete as jest.Mock).mockReturnValue({ mutateAsync });
  providerSettings.mockReturnValue([]);
  changeProvider.mockResolvedValue(undefined);
  loginRecords.mockReturnValue({ status: "pending" });
  adminRecords.mockReturnValue({ status: "success", data: [provider, login] });
});

it("keeps both drawers available when admin read access does not grant provider ownership", async () => {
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
  expect(providerRow.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(providerRow.queryByRole("button", { name: "Delete" })).toBeNull();
  fireEvent.click(providerRow.getByRole("button", { name: "Subject" }));
  expect(providerRow.getByText("Subject technical-subject")).toBeTruthy();
  fireEvent.click(providerRow.getByRole("button", { name: "Identity" }));
  expect(providerRow.getByText("Outbound provider identity")).toBeTruthy();
  expect(providerRow.queryByRole("checkbox")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  expect(screen.getByText("Creating association")).toBeTruthy();
  const loginRow = within(screen.getByText(login.id).closest("article")!);
  fireEvent.click(loginRow.getByRole("button", { name: "Edit" }));
  expect(loginRow.getByText(`Editing ${login.id}`)).toBeTruthy();
  fireEvent.click(loginRow.getByRole("button", { name: "Delete" }));
  await act(async () => fireEvent.click(loginRow.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: login.id }]]);
  mutateAsync.mockClear();

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: login.id }]]);
});

it("uses Store owner commands for connections, defaults and assignments in one selection", async () => {
  const assistant: IAdminRecord = {
    ...provider,
    id: "assistant-assignment",
    variant: "provider-assignment",
    subjectId: "assistant",
    ownerId: null,
  };
  const fallback: IAdminRecord = {
    ...provider,
    id: "default-assignment",
    variant: "provider-default",
    ownerId: null,
  };
  adminRecords.mockReturnValue({
    status: "success",
    data: [provider, assistant, fallback, login],
  });
  providerSettings.mockReturnValue([
    {
      connections: [
        {
          ...provider,
          version: "version",
          active: true,
          label: "Provider",
          provider: "openai",
        },
      ],
      assignments: [assistant, fallback],
    },
  ]);

  renderTable();
  expect(providerSettings).toHaveBeenLastCalledWith("store-owner", [
    provider.storeId,
  ]);
  for (const row of [provider, assistant, fallback]) {
    const card = within(screen.getByText(row.id).closest("article")!);
    fireEvent.click(card.getByRole("button", { name: "Edit" }));
    expect(card.getByText(`Configuring ${row.id}`)).toBeTruthy();
  }

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("4 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));

  const commands = changeProvider.mock.calls.map(([request]) => request.data);
  expect(commands).toEqual([
    {
      operation: "revoke",
      storeId: provider.storeId,
      connectionId: provider.id,
      expectedVersion: "version",
    },
    ...[assistant, fallback].map(({ id }) => ({
      operation: "remove-assignment",
      storeId: provider.storeId,
      connectionId: provider.id,
      assignmentId: id,
    })),
  ]);
  expect(mutateAsync).toHaveBeenCalledWith({ id: login.id });
});

it("retains a failed provider removal in the selection after another row succeeds", async () => {
  providerSettings.mockReturnValue([
    {
      connections: [{ ...provider, active: true }],
      assignments: [],
    },
  ]);
  changeProvider.mockRejectedValueOnce(
    new Error("Provider operation rejected"),
  );

  renderTable();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));

  expect(screen.getByRole("alert").textContent).toContain(
    "Couldn’t remove 1 selected row",
  );
  expect(screen.getByText("1 selected")).toBeTruthy();
  expect(
    (
      screen.getByRole("checkbox", {
        name: `Select row ${provider.id}`,
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  expect(
    (
      screen.getByRole("checkbox", {
        name: `Select row ${login.id}`,
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
});

it.each([
  ["subjectId", "Initial subject"],
  ["identityId", "Initial identity"],
] as const)(
  "passes the scoped %s into Add on an empty page",
  (field, label) => {
    adminRecords.mockReturnValue({ status: "success", data: [] });
    renderTable({ [field]: scopeId });
    fireEvent.click(screen.getByRole("button", { name: "Add new" }));
    expect(screen.getByLabelText(label).textContent).toBe(scopeId);
  },
);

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
