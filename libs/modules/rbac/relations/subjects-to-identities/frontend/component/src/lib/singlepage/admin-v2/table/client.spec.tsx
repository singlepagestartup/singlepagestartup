/** @jest-environment jsdom */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { api } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as IdentityOverview } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form/ClientComponent";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import type { IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { ReactNode } from "react";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/shared-ui-shadcn", () => ({
  ...jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/test-utils/shadcn-mocks",
  ).adminV2ShadcnMocks,
  ...jest.requireActual("@sps/shared-ui-shadcn/tabs"),
}));
jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/client", () => ({
  api: { delete: jest.fn(), find: jest.fn(), findById: jest.fn() },
  Provider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    connectAdminProvider: jest.fn(),
    rotateAdminProvider: jest.fn(),
    revokeAdminProvider: jest.fn(),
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
jest.mock("@sps/rbac/models/identity/frontend/component", () => {
  const { ProviderDetails } = jest.requireActual(
    "@sps/rbac/models/identity/frontend/component/src/lib/singlepage/admin-v2/form/ProviderDetails",
  );
  return {
    Component: ({ data, providerIdentity, language, relationSections }: any) =>
      providerIdentity ? (
        <ProviderDetails
          id={data.id}
          language={language}
          relationSections={relationSections}
        />
      ) : (
        <p>Identity {data.id}</p>
      ),
  };
});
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
  and: [{ column: "subjectId", method: "eq", value: scopeId }],
};
const association = {
  createdAt: new Date(),
  updatedAt: new Date(),
  orderIndex: 0,
  className: null,
};
const login: IModel = {
  ...association,
  id: "login-relation",
  variant: "default",
  subjectId: scopeId,
  identityId: "login-identity",
};
const provider: IModel = {
  ...association,
  id: "provider-relation",
  variant: "provider-connection",
  subjectId: scopeId,
  identityId: "provider-identity",
};
const records = api.find as unknown as jest.Mock;
const detail = api.findById as jest.Mock;
const mutateAsync = jest.fn().mockResolvedValue(undefined);
const changeProvider = subjectApi.connectAdminProvider as jest.Mock;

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
  changeProvider.mockResolvedValue(undefined);
  records.mockReturnValue({ status: "success", data: [provider, login] });
  detail.mockReturnValue({ status: "success", data: provider });
});

it("deletes the exact provider relation from the Subject table without Store owner settings", async () => {
  renderTable();

  expect(records.mock.lastCall?.[0].params).toEqual({
    filters,
    offset: 0,
    limit: 101,
  });
  const providerRow = within(screen.getByText(provider.id).closest("article")!);
  expect(providerRow.getByText("provider-connection")).toBeTruthy();
  expect(providerRow.getByText(scopeId)).toBeTruthy();
  expect(providerRow.queryByRole("button", { name: "Edit" })).toBeNull();
  fireEvent.click(providerRow.getByRole("button", { name: "Subject" }));
  expect(providerRow.getByText(`Subject ${scopeId}`)).toBeTruthy();
  fireEvent.click(providerRow.getByRole("button", { name: "Identity" }));
  expect(providerRow.getByText("Outbound provider identity")).toBeTruthy();
  fireEvent.click(providerRow.getByRole("checkbox"));
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: provider.id }]]);
  expect(changeProvider).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  expect(screen.getByText("Creating association")).toBeTruthy();
  const loginRow = within(screen.getByText(login.id).closest("article")!);
  fireEvent.click(loginRow.getByRole("button", { name: "Edit" }));
  expect(loginRow.getByText(`Editing ${login.id}`)).toBeTruthy();
  fireEvent.click(loginRow.getByRole("button", { name: "Delete" }));
  await act(async () => fireEvent.click(loginRow.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([
    [{ id: provider.id }],
    [{ id: login.id }],
  ]);
});

it("keeps historical connections readable and excludes them from bulk deletion", async () => {
  const historical = {
    ...provider,
    id: "history-relation",
    variant: "provider-connection-history",
  };
  records.mockReturnValue({
    status: "success",
    data: [historical, login],
  });
  renderTable();
  const row = within(screen.getByText(historical.id).closest("article")!);
  expect(row.getByRole("button", { name: "Identity" })).toBeTruthy();
  expect(row.queryByRole("button", { name: "Delete" })).toBeNull();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
  expect(mutateAsync.mock.calls).toEqual([[{ id: login.id }]]);
});

it("retains a failed provider removal in the selection after another row succeeds", async () => {
  mutateAsync.mockRejectedValueOnce(
    Object.assign(
      new Error(
        "Conflict error. The provider connection is retained for its history",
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
    "This connection is part of the execution or transaction history.",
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
  records.mockReturnValue({ status: "success", data: [provider] });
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
  expect(records.mock.lastCall?.[0].params).toEqual({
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
  expect(mutateAsync.mock.calls).toEqual([[{ id: provider.id }]]);
});

it.each([
  {
    status: 409,
    message:
      "Conflict error. The provider connection is retained for its history",
    expected:
      "This connection is part of the execution or transaction history.",
  },
  {
    status: 403,
    message: "Provider delete rejected",
    expected: "Couldn’t complete the action.",
  },
])(
  "shows a standalone provider delete failure ($status) and permits retry",
  async ({ status, message, expected }) => {
    mutateAsync.mockRejectedValueOnce(
      Object.assign(new Error(message), { status }),
    );
    const { rerender } = render(standaloneRow());

    expect(detail.mock.lastCall?.[0].id).toBe(provider.id);
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
    expect(screen.getByRole("alert").textContent).toBe(expected);
    expect(screen.getByText(provider.id)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => fireEvent.click(screen.getByTestId("alert-action")));
    expect(mutateAsync.mock.calls).toEqual([
      [{ id: provider.id }],
      [{ id: provider.id }],
    ]);
    detail.mockReturnValue({ status: "error", error: { status: 404 } });
    rerender(standaloneRow());
    expect(screen.queryByText(provider.id)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

it("shows a loading state while the standard detail query is pending", () => {
  detail.mockReturnValue({ isLoading: true, isPending: true });
  render(standaloneRow());
  expect(screen.getByTestId("skeleton")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});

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
    records.mockReturnValue({ status: "success", data: [] });
    renderTable({ [field]: scopeId });
    fireEvent.click(screen.getByRole("button", { name: "Add new" }));
    expect(screen.getByLabelText(label).textContent).toBe(scopeId);
  },
);

it("does not render a stale provider row after the list grant is revoked", () => {
  records.mockReturnValue({
    status: "error",
    isError: true,
    error: { status: 403 },
    data: [provider],
  });

  renderTable();
  expect(screen.queryByText(provider.id)).toBeNull();
});

it("retains the Subject filter when searching by variant", () => {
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

    expect(records.mock.lastCall?.[0].params.filters).toEqual({
      ...filters,
      and: [
        ...filters.and,
        { column: "variant", method: "ilike", value: "provider-connection" },
      ],
    });
  } finally {
    jest.useRealTimers();
  }
});
