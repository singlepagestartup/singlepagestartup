const mockAppend = jest.fn();
const mockInvalidate = jest.fn();
const mockSetQueryData = jest.fn();
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: jest.fn() }) },
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "request" }));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({ api: {} }));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  clientHost: "http://localhost",
  route: "/api/rbac/subjects",
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: jest.fn(),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  queryClient: {
    invalidateQueries: mockInvalidate,
    setQueryData: mockSetQueryData,
  },
  appendToListQueries: mockAppend,
}));
jest.mock("@tanstack/react-query", () => ({
  useMutation: (props: unknown) => props,
}));

import { action } from "./update";

describe("Own-profile avatar cache", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("reset refreshes mixed relation lists and saves an empty avatar", () => {
    const mutation = action({}) as any;
    mutation.onSuccess(
      { file: null, relation: null },
      { id: "owner", socialModuleProfileId: "own-profile" },
    );
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
    expect(mockAppend).not.toHaveBeenCalled();
    expect(mockSetQueryData).toHaveBeenCalledWith(
      ["/api/rbac/subjects/owner/social-module/profiles/own-profile/avatar"],
      { file: null, relation: null },
    );
  });

  test("replacement preserves the returned link and updates the file cache", () => {
    const mutation = action({}) as any;
    const relation = { id: "new-link", profileId: "own-profile" };
    const file = { id: "new-file" };
    mutation.onSuccess(
      { file, relation },
      { socialModuleProfileId: "own-profile" },
    );
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
    expect(mockAppend).toHaveBeenCalledWith(
      expect.anything(),
      "/api/social/profiles-to-file-storage-module-files",
      relation,
    );
    expect(mockAppend).toHaveBeenCalledWith(
      expect.anything(),
      "/api/file-storage/files",
      file,
    );
  });
});
