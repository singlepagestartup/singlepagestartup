import { queryClient } from "@sps/shared-frontend-client-api";
import { action as createEmployee } from "./create";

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
  api: { ecommerceModuleStoreFindByIdEmployeeCreate: jest.fn() },
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "request" }));

it("refreshes the owner's employees and profile lists when an employee is created", async () => {
  const owner = "/api/rbac/subjects/owner";
  const profiles = owner + "/social-module/profiles";
  const employees = owner + "/ecommerce-module/stores/store/employees";
  const otherOwner = [
    "/api/rbac/subjects/other/ecommerce-module/stores/store/employees",
  ];
  const sameOwnerOtherStore = [
    owner + "/ecommerce-module/stores/another/employees",
  ];
  const keys = [
    [owner + "/ecommerce-module/stores", "storeSlug=store"],
    [employees, "offset=0"],
    [profiles],
    [profiles, "filters[and][0][column]=variant"],
  ];
  for (const key of [...keys, otherOwner, sameOwnerOtherStore])
    queryClient.setQueryData(key, []);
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

  await (createEmployee({}) as any).onSuccess(result, {
    id: "owner",
    data: command.employee,
  });

  for (const key of keys) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  }
  expect(queryClient.getQueryState(otherOwner)?.isInvalidated).toBe(false);
  expect(queryClient.getQueryState(sameOwnerOtherStore)?.isInvalidated).toBe(
    false,
  );
  expect(mockAddAction).toHaveBeenCalledWith(
    expect.objectContaining({
      type: "mutation",
      name: owner + "/ecommerce-module/stores/store/employees",
      props: { kind: command.kind },
      result: { kind: result.kind, id: result.data.id },
    }),
  );
});
