import { queryClient } from "@sps/shared-frontend-client-api";
import { crmWorkspace } from "./index";

const mockAddAction = jest.fn();
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useMutation: (options: unknown) => options,
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  ...jest.requireActual("@sps/shared-frontend-client-api"),
  queryClient: new (jest.requireActual("@tanstack/react-query").QueryClient)(),
}));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: mockAddAction }) },
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { crmWorkspace: { createEmployee: jest.fn() } },
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  crmWorkspaceRoutes: {
    createEmployee: {
      path: ({ storeId }: { storeId: string }) => `stores/${storeId}/employees`,
    },
  },
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:4000",
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "request" }));

it("refreshes the owner's employees and profile lists when an employee is created", async () => {
  const owner = "/api/rbac/subjects/owner";
  const profiles = owner + "/social-module/profiles";
  const employees = owner + "/crm-module/workspace/employees";
  const otherOwner = [
    "/api/rbac/subjects/other/crm-module/workspace/employees",
    "storeId=other-store",
  ];
  const keys = [
    [employees, "storeId=store"],
    [profiles],
    [profiles, "filters[and][0][column]=variant"],
  ];
  for (const key of [...keys, otherOwner]) queryClient.setQueryData(key, []);
  const command = {
    kind: "create-employee",
    employee: { storeId: "store", name: "Ирина", operationKey: "operation" },
  };
  const result = {
    kind: command.kind,
    data: {
      id: "employee",
      profileId: "profile",
      chatId: "chat",
      threadId: "thread",
    },
  };

  await (crmWorkspace.useCreateEmployee("owner") as any).onSuccess(
    result,
    command.employee,
  );

  for (const key of keys) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  }
  expect(queryClient.getQueryState(otherOwner)?.isInvalidated).toBe(false);
  expect(mockAddAction).toHaveBeenCalledWith(
    expect.objectContaining({
      type: "mutation",
      name: owner + "/crm-module/workspace/stores/store/employees",
      props: { kind: command.kind },
      result: { kind: result.kind, id: result.data.id },
    }),
  );
});
