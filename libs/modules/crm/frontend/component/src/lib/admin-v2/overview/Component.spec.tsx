/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import {
  AdminV2Overview,
  AdminV2SidebarModuleItem,
} from "@sps/crm/frontend/component";
import { useAdminRecords as useFunnels } from "@sps/crm/models/funnel/sdk/client";
import { useAdminRecords as useStages } from "@sps/crm/models/stage/sdk/client";
import { useAdminRecords as useTasks } from "@sps/crm/models/task/sdk/client";
import { useAdminRecords as useTasksToStages } from "@sps/crm/relations/tasks-to-stages/sdk/client";

jest.mock("server-only", () => ({}));
jest.mock("@sps/crm/models/funnel/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));
jest.mock("@sps/crm/models/stage/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));
jest.mock("@sps/crm/models/task/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));
jest.mock("@sps/crm/relations/tasks-to-stages/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));
jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/form/relations",
  () => ({
    AdditionalRelations: (props: Record<string, string>) => (
      <div data-testid="relations">{JSON.stringify(props)}</div>
    ),
  }),
);

const id = "9c1b6056-4296-4db0-b4aa-5fd3c829d6b6";
const routes = [
  { resource: "funnel", useRecords: useFunnels },
  { resource: "stage", useRecords: useStages },
  { resource: "task", useRecords: useTasks },
] as const;

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(useFunnels).mockReturnValue({
    isSuccess: true,
    data: [{ id, name: "Sales" }],
  } as ReturnType<typeof useFunnels>);
  jest.mocked(useStages).mockReturnValue({
    isSuccess: true,
    data: [{ id, name: "Review" }],
  } as ReturnType<typeof useStages>);
  jest.mocked(useTasks).mockReturnValue({
    isSuccess: true,
    data: [{ id, status: "active" }],
  } as ReturnType<typeof useTasks>);
  jest.mocked(useTasksToStages).mockReturnValue({
    isSuccess: true,
    data: [{ id, revision: 1 }],
  } as ReturnType<typeof useTasksToStages>);
});

it.each(routes)(
  "opens $resource records and scopes relations to the selected record",
  (route) => {
    const { resource, useRecords } = route;

    const { rerender } = render(
      <AdminV2Overview
        language="ru"
        isServer={false}
        url={`/admin/crm/${resource}`}
      />,
    );
    expect(screen.getByRole("link", { name: id }).getAttribute("href")).toBe(
      `/ru/admin/crm/${resource}/${id}`,
    );
    expect(screen.queryByTestId("relations")).toBeNull();

    rerender(
      <AdminV2Overview
        language="ru"
        isServer={false}
        url={`/admin/crm/${resource}/${id}`}
      />,
    );
    expect(useRecords).toHaveBeenLastCalledWith({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: id }] },
        limit: 1,
      },
    });
    expect(
      screen.getByRole("link", { name: /^Back to / }).getAttribute("href"),
    ).toBe(`/ru/admin/crm/${resource}`);
    expect(
      JSON.parse(screen.getByTestId("relations").textContent ?? ""),
    ).toEqual({
      module: "crm",
      name: resource,
      id,
      language: "ru",
    });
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
  expect(useTasks).not.toHaveBeenCalled();
  expect(screen.queryByTestId("relations")).toBeNull();

  jest.mocked(useTasks).mockReturnValue({
    isError: true,
    data: [{ id }],
    error: Object.assign(new Error("Access denied"), { status: 403 }),
  } as unknown as ReturnType<typeof useTasks>);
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
  expect(screen.getAllByRole("link", { name: "task" })).toHaveLength(2);
  expect(screen.queryByRole("link", { name: "tasks-to-stages" })).toBeNull();
  expect(useTasksToStages).not.toHaveBeenCalled();
});

it("keeps the saved details mounted after a transient refresh error", () => {
  jest.mocked(useTasks).mockReturnValue({
    isError: true,
    data: [{ id }],
    error: new Error("Network unavailable"),
  } as ReturnType<typeof useTasks>);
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
