/** @jest-environment jsdom */
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  AdminV2Overview,
  AdminV2SidebarModuleItem,
} from "@sps/crm/frontend/component";
import {
  api as funnelApi,
  useAdminRecords as useFunnels,
} from "@sps/crm/models/funnel/sdk/client";
import {
  api as stageApi,
  useAdminRecords as useStages,
} from "@sps/crm/models/stage/sdk/client";
import {
  api as taskApi,
  useAdminRecords as useTasks,
} from "@sps/crm/models/task/sdk/client";
import { useAdminRecords as useTasksToStages } from "@sps/crm/relations/tasks-to-stages/sdk/client";
import { Component as Funnel } from "@sps/crm/models/funnel/frontend/component";
import { relationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

jest.mock("server-only", () => ({}));
jest.mock("@sps/crm/models/funnel/sdk/client", () => {
  const actual = jest.requireActual("@sps/crm/models/funnel/sdk/client");
  return {
    ...actual,
    useAdminRecords: jest.fn(),
    api: {
      ...actual.api,
      find: jest.fn(),
      findById: jest.fn(),
      delete: jest.fn(),
    },
  };
});
jest.mock("@sps/crm/models/stage/sdk/client", () => {
  const actual = jest.requireActual("@sps/crm/models/stage/sdk/client");
  return {
    ...actual,
    useAdminRecords: jest.fn(),
    api: {
      ...actual.api,
      find: jest.fn(),
      findById: jest.fn(),
      delete: jest.fn(),
    },
  };
});
jest.mock("@sps/crm/models/task/sdk/client", () => {
  const actual = jest.requireActual("@sps/crm/models/task/sdk/client");
  return {
    ...actual,
    useAdminRecords: jest.fn(),
    api: {
      ...actual.api,
      find: jest.fn(),
      findById: jest.fn(),
      delete: jest.fn(),
    },
  };
});
jest.mock("@sps/crm/relations/tasks-to-stages/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));
jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/form/relations",
  () => ({
    ...jest.requireActual(
      "@sps/shared-frontend-components/singlepage/admin-v2/form/relations",
    ),
    FormRelations: ({
      children,
      sections,
      ...scope
    }: {
      children?: ReactNode;
      sections?: unknown;
    }) => (
      <>
        <div data-testid="relations">{JSON.stringify(scope)}</div>
        {children}
      </>
    ),
  }),
);

const id = "9c1b6056-4296-4db0-b4aa-5fd3c829d6b6";
const routes = [
  { resource: "funnel", useRecords: useFunnels, api: funnelApi },
  { resource: "stage", useRecords: useStages, api: stageApi },
  { resource: "task", useRecords: useTasks, api: taskApi },
] as const;

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(funnelApi.findById)
    .mockReturnValue({ data: { id, name: "Sales" } } as ReturnType<
      typeof funnelApi.findById
    >);
  jest
    .mocked(stageApi.findById)
    .mockReturnValue({ data: { id, name: "Review" } } as ReturnType<
      typeof stageApi.findById
    >);
  jest
    .mocked(taskApi.findById)
    .mockReturnValue({ data: { id, status: "active" } } as ReturnType<
      typeof taskApi.findById
    >);
  for (const sdk of [funnelApi, stageApi, taskApi]) {
    jest
      .mocked(sdk.delete)
      .mockReturnValue({ mutateAsync: jest.fn() } as ReturnType<
        typeof sdk.delete
      >);
  }
  jest.mocked(useFunnels).mockReturnValue({
    status: "success",
    data: [{ id, name: "Sales" }],
  } as ReturnType<typeof useFunnels>);
  jest.mocked(funnelApi.find).mockReturnValue({
    status: "success",
    data: [{ id, name: "Sales" }],
  } as ReturnType<typeof funnelApi.find>);
  jest.mocked(useStages).mockReturnValue({
    status: "success",
    data: [{ id, name: "Review" }],
  } as ReturnType<typeof useStages>);
  jest.mocked(stageApi.find).mockReturnValue({
    status: "success",
    data: [{ id, name: "Review" }],
  } as ReturnType<typeof stageApi.find>);
  jest.mocked(useTasks).mockReturnValue({
    status: "success",
    data: [{ id, status: "active" }],
  } as ReturnType<typeof useTasks>);
  jest.mocked(taskApi.find).mockReturnValue({
    status: "success",
    data: [{ id, status: "active" }],
  } as ReturnType<typeof taskApi.find>);
  jest.mocked(useTasksToStages).mockReturnValue({
    status: "success",
    data: [{ id, revision: 1 }],
  } as ReturnType<typeof useTasksToStages>);
});

it.each(routes)(
  "opens $resource records and scopes relations to the selected record",
  (route) => {
    const { resource, api } = route;

    render(
      <AdminV2Overview
        language="ru"
        isServer={false}
        url={`/admin/crm/${resource}`}
      />,
    );
    expect(screen.getByPlaceholderText("Search entities...")).toBeTruthy();
    expect(screen.queryByTestId("relations")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = within(screen.getByRole("dialog", { name: "Edit" }));
    expect(
      dialog.getByRole("heading", {
        name: new RegExp(`^Update ${resource}$`, "i"),
      }),
    ).toBeTruthy();
    expect(
      JSON.parse(dialog.getByTestId("relations").textContent ?? ""),
    ).toEqual({ module: "crm", name: resource, id, language: "ru" });
    expect(api.findById).toHaveBeenLastCalledWith({ id });
  },
);

it("avoids reading invalid records and hides relations when a read is denied", () => {
  const { rerender } = render(
    <AdminV2Overview
      language="ru"
      isServer={false}
      url="/admin/crm/task/invalid"
    />,
  );
  expect(screen.getByText("Record not found.")).toBeTruthy();
  expect(taskApi.findById).not.toHaveBeenCalled();
  expect(screen.queryByTestId("relations")).toBeNull();

  jest.mocked(taskApi.findById).mockReturnValue({
    isError: true,
    data: { id },
    error: Object.assign(new Error("Access denied"), { status: 403 }),
  } as ReturnType<typeof taskApi.findById>);
  rerender(
    <AdminV2Overview
      language="ru"
      isServer={false}
      url={`/admin/crm/task/${id}`}
    />,
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByTestId("relations")).toBeNull();
});

it("keeps relation tables off the module overview and sidebar", () => {
  const props = { language: "ru", isServer: false, url: "/admin/crm" };
  render(
    <>
      <AdminV2SidebarModuleItem {...props} />
      <AdminV2Overview {...props} />
    </>,
  );
  expect(
    screen.getByRole("link", { name: "task" }).getAttribute("data-model"),
  ).toBe("task");
  expect(
    screen
      .getAllByRole("link", { name: "Open model" })
      .map((link) => link.getAttribute("href")),
  ).toContain("/ru/admin/crm/task");
  expect(screen.queryByRole("link", { name: "tasks-to-stages" })).toBeNull();
  expect(useTasksToStages).not.toHaveBeenCalled();
});

it("keeps the saved details mounted after a transient refresh error", () => {
  jest.mocked(taskApi.findById).mockReturnValue({
    isError: true,
    data: { id },
    error: new Error("Network unavailable"),
  } as ReturnType<typeof taskApi.findById>);
  render(
    <AdminV2Overview
      language="ru"
      isServer={false}
      url={`/admin/crm/task/${id}`}
    />,
  );

  expect(screen.getByRole("alert").textContent).toBe(
    "Couldn’t refresh the record.",
  );
  expect(screen.getByTestId("relations")).toBeTruthy();
});

it("keeps the store filter when the Funnel table is embedded in Relations", () => {
  const { Table } = relationTable(Funnel);
  const storeId = "9c1b6056-4296-4db0-b4aa-5fd3c829d6b7";
  const filters = {
    and: [{ column: "storeId", method: "eq" as const, value: storeId }],
  };
  render(
    <Table
      scope={{
        module: "ecommerce",
        name: "store",
        id: storeId,
        language: "ru",
      }}
      module="crm"
      type="model"
      name="funnel"
      language="ru"
      title="Funnels"
      columns={[{ label: "ID", cell: (record) => record.id }]}
      getEndpoints={() => ({})}
      searchableFields={[{ column: "id", match: "uuid" }]}
      apiProps={{ params: { filters } }}
    />,
  );
  expect(funnelApi.find).toHaveBeenLastCalledWith(
    expect.objectContaining({ params: expect.objectContaining({ filters }) }),
  );
  expect(screen.getByText(id, { exact: true })).toBeTruthy();
});
