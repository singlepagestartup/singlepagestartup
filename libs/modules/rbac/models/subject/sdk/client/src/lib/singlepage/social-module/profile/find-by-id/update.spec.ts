import { queryClient } from "@sps/shared-frontend-client-api";
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useMutation: (options: unknown) => options,
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  ...jest.requireActual("@sps/shared-frontend-client-api"),
  queryClient: new (jest.requireActual("@tanstack/react-query").QueryClient)(),
}));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: jest.fn() }) },
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({ api: {} }));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:4000",
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "request" }));

import { action as update } from "./update";

it("patches the actual factory Profile detail cache, including keys with query parameters", () => {
  const key = ["/api/social/profiles/profile", "language=en"];
  queryClient.setQueryData(key, { id: "profile", title: { en: "Old" } });
  const profile = { id: "profile", title: { en: "New" } };
  (update({}) as any).onSuccess(profile, { id: "owner" });
  expect(queryClient.getQueryData(key)).toEqual(profile);
});
