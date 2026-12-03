/** @jest-environment jsdom */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  api,
  useAdminRecords,
  useDeleteAdminRecord,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as IdentityOverview } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form/ClientComponent";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import type { IAdminRecord } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { ReactNode } from "react";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/shared-ui-shadcn", () => ({
  ...jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/test-utils/shadcn-mocks",
  ).adminV2ShadcnMocks,
  ...jest.requireActual("@sps/shared-ui-shadcn/tabs"),
}));
jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/client", () => ({
  api: { delete: jest.fn(), find: jest.fn() },
  Provider: ({ children }: { children: ReactNode }) => children,
  useAdminRecords: jest.fn(),
  useDeleteAdminRecord: jest.fn(),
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
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity",
  () => ({
    Component: ({ data }: { data: { id: string } }) => (
      <p>Identity {data.id}</p>
    ),
  }),
);
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject",
  () => ({
    Component: ({ data }: { data: { id: string } }) => <p>Subject {data.id}</p>,
  }),
);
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
const deleteAdminRecord = jest.fn().mockResolvedValue(undefined);
const providerSettings = subjectApi.useProviderAssociationSettings as jest.Mock;
const changeProvider = subjectApi.changeProviderConnection as jest.Mock;

function renderTable(props: { subjectId?: string; identityId?: string } = {}) {
  return render(
    <SubjectsToIdentities
      language="en"
      isServer={false}
      variant="admin-v2-table"
      apiProps={{ params: { filters } }}
      {...props}
    />,
  );
}

function standaloneRow(readOnly = false) {
  return (
    <SubjectsToIdentities
      language="en"
      isServer={false}
      variant="admin-v2-table-row"
      module="rbac"
      name="subjects-to-identities"
      data={{ id: provider.id }}
      readOnly={readOnly}
    />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (api.delete as jest.Mock).mockReturnValue({ mutateAsync });
  (useDeleteAdminRecord as jest.Mock).mockReturnValue({
    mutateAsync: deleteAdminRecord,
  });
  providerSettings.mockReturnValue([]);
  changeProvider.mockResolvedValue(undefined);
  loginRecords.mockReturnValue({ status: "pending" });
  adminRecords.mockReturnValue({ status: "success", data: [provider, login] });
});

it("deletes the exact provider relation from the Subject table without Store owner settings", async () => {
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
  fireEvent.click(providerRow.getByRole("button", { name: "Subject" }));
  expect(providerRow.getByText("Subject technical-subject")).toBeTruthy();
  fireEvent.click(providerRow.getByRole("button", { name: "Identity" }));
  expect(providerRow.getByText("Outbound provider identity")).toBeTruthy();
  fireEvent.click(providerRow.getByRole("checkbox"));
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
  expect(deleteAdminRecord.mock.calls).toEqual([[{ id: provider.id }]]);
  expect(mutateAsync).not.toHaveBeenCalled();
  expect(changeProvider).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  expect(screen.getByText("Creating association")).toBeTruthy();
  const loginRow = within(screen.getByText(login.id).closest("article")!);
  fireEvent.click(loginRow.getByRole("button", { name: "Edit" }));
  expect(loginRow.getByText(`Editing ${login.id}`)).toBeTruthy();
  fireEvent.click(loginRow.getByRole("button", { name: "Delete" }));
  await act(async () => fireEvent.click(loginRow.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: login.id }]]);
});

it("deletes connections, defaults, and assignments by row ID while preserving Store owner edits", async () => {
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
  const inactive: IAdminRecord = {
    ...provider,
    id: "inactive-connection",
    identityId: "inactive-identity",
  };
  const pendingAssignment = Promise.withResolvers<void>();
  deleteAdminRecord.mockImplementationOnce(() => pendingAssignment.promise);
  adminRecords.mockReturnValue({
    status: "success",
    data: [provider, assistant, fallback, inactive, login],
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
        { ...inactive, active: false },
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
  const inactiveRow = within(screen.getByText(inactive.id).closest("article")!);
  expect(inactiveRow.getByText("Revoked")).toBeTruthy();

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("5 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));

  expect(deleteAdminRecord.mock.calls).toEqual(
    [assistant, fallback].map(({ id }) => [{ id }]),
  );
  await act(async () => pendingAssignment.resolve());
  expect(deleteAdminRecord.mock.calls).toEqual(
    [assistant, fallback, provider, inactive].map(({ id }) => [{ id }]),
  );
  expect(mutateAsync).toHaveBeenCalledWith({ id: login.id });
  expect(changeProvider).not.toHaveBeenCalled();
});

it("retains a failed provider removal in the selection after another row succeeds", async () => {
  deleteAdminRecord.mockRejectedValueOnce(
    Object.assign(
      new Error(
        "Conflict error. Delete this connection's provider assignments and defaults first",
      ),
      { status: 409 },
    ),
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
  expect(screen.getByRole("alert").textContent).toContain(
    "Delete this connection’s provider assignments and defaults first.",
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

it("deletes the relation from the reverse provider Identity Subjects tab", async () => {
  adminRecords.mockReturnValue({ status: "success", data: [provider] });
  render(
    <IdentityOverview
      language="en"
      isServer={false}
      variant="admin-v2-form"
      data={{ id: provider.identityId }}
      providerIdentity
    />,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  expect(screen.getByRole("tab", { name: "Subjects" })).toBeTruthy();
  expect(adminRecords.mock.lastCall?.[0].params).toEqual({
    filters: {
      and: [{ column: "identityId", method: "eq", value: provider.identityId }],
    },
    offset: 0,
    limit: 101,
  });
  expect(screen.queryByRole("button", { name: "Add new" })).toBeNull();
  const row = within(screen.getByText(provider.id).closest("article")!);
  fireEvent.click(row.getByRole("button", { name: "Subject" }));
  expect(row.getByText(`Subject ${provider.subjectId}`)).toBeTruthy();
  fireEvent.click(row.getByRole("button", { name: "Identity" }));
  expect(row.getByText(`Identity ${provider.identityId}`)).toBeTruthy();
  fireEvent.click(row.getByRole("button", { name: "Delete" }));
  await act(async () => fireEvent.click(row.getByTestId("alert-action")));
  expect(deleteAdminRecord.mock.calls).toEqual([[{ id: provider.id }]]);
});

it.each([
  {
    status: 409,
    message:
      "Conflict error. Resolve this connection's pending funded executions first",
    expected: "Resolve this connection’s pending funded executions first.",
  },
  {
    status: 403,
    message: "Provider delete rejected",
    expected: "Couldn’t complete the action.",
  },
])(
  "shows a standalone provider delete failure ($status) and permits retry",
  async ({ status, message, expected }) => {
    deleteAdminRecord.mockRejectedValueOnce(
      Object.assign(new Error(message), { status }),
    );
    adminRecords.mockReturnValue({ status: "success", data: [provider] });
    const { rerender } = render(standaloneRow());

    expect(adminRecords.mock.lastCall?.[0].params).toEqual({
      filters: { and: [{ column: "id", method: "eq", value: provider.id }] },
      offset: 0,
      limit: 1,
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
    expect(screen.getByRole("alert").textContent).toBe(expected);
    expect(screen.getByText(provider.id)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
    expect(deleteAdminRecord.mock.calls).toEqual([
      [{ id: provider.id }],
      [{ id: provider.id }],
    ]);
    adminRecords.mockReturnValue({ status: "success", data: [] });
    rerender(standaloneRow());
    expect(screen.queryByText(provider.id)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

it("keeps both endpoints available on a read-only standalone provider relation", () => {
  render(standaloneRow(true));
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.getByRole("button", { name: "Subject" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Identity" })).toBeTruthy();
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
