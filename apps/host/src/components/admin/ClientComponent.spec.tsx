/** @jest-environment jsdom */
/**
 * BDD Suite: administration while the current session changes.
 * Given: the reader can be pending, refused, or associated with another account.
 * When: Admin V1 or V2 mounts and the visitor switches accounts.
 * Then: the previous administrator’s screen closes and a sign-in redirect
 * only occurs after the visitor session is known.
 */
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { IProps as ISubjectClientProps } from "@sps/rbac/models/subject/sdk/client";
import type { IModel as ISubject } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IRole } from "@sps/rbac/models/role/sdk/model";
import type { IModel as ISubjectRole } from "@sps/rbac/relations/subjects-to-roles/sdk/model";
import type { IFindProps } from "@sps/shared-frontend-api";

type ISubjectFixture = Pick<ISubject, "id">;
type IRoleFixture = Pick<IRole, "id" | "slug">;
type ISubjectRoleFixture = Pick<ISubjectRole, "subjectId" | "roleId">;
interface IFixtureReaderProps<T> {
  apiProps?: { params?: IFindProps["params"] };
  children: (result: { data: T[] }) => ReactNode;
}

jest.mock("client-only", () => ({}), { virtual: true });
const mockCreatePublicReadPermission = jest.fn();
const mockPermissionError = jest.fn();
jest.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mockPermissionError(...args) },
}));
const mockRouter = { replace: jest.fn() };
const mockQueryClient = { invalidateQueries: jest.fn() };
let mockSubject: ISubjectFixture | undefined;
let mockAuthenticated = true;
let mockSessionPending = false;
let mockSessionFetching = false;
let mockSessionError: Error | undefined;
let mockSubjectRoles: ISubjectRoleFixture[];
let mockRoles: IRoleFixture[];
let mockAuthorizedSubjects: Set<string>;

function mockRequireRoleReadAccess() {
  // Even a server-side refusal would leave an unintended protected request in
  // the browser. The fake readers reject requests from an ineligible session.
  if (
    !mockSubject ||
    !mockAuthenticated ||
    !mockAuthorizedSubjects.has(mockSubject.id)
  ) {
    throw new Error("Unexpected protected role read");
  }
}

jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  useRouter: () => mockRouter,
}));
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: () => mockQueryClient,
  useMutationState: () => [],
}));
jest.mock("react-jwt", () => ({
  useJwt: (token: string) => ({
    decodedToken: token && mockSubject ? { subject: mockSubject } : null,
    isExpired: false,
  }),
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: ({ children }: { children: ReactNode }) => children,
  api: {
    createPublicReadPermission: () => ({
      mutateAsync: mockCreatePublicReadPermission,
    }),
    authenticationInit: () => ({ isError: false, isFetching: false }),
    authenticationMe: (
      props: ISubjectClientProps["IAuthenticationMeProps"],
    ) => ({
      data:
        props.subjectId && mockSubject
          ? { ...mockSubject, authenticated: mockAuthenticated }
          : undefined,
      isPending: mockSessionPending,
      isFetching: mockSessionFetching,
      error: mockSessionError,
    }),
    authenticationIsAuthorized: () => {
      const authorized = Boolean(
        mockSubject && mockAuthorizedSubjects.has(mockSubject.id),
      );
      return {
        data: authorized ? { ok: true } : undefined,
        isError: !authorized,
      };
    },
  },
}));

jest.mock("@sps/rbac/relations/subjects-to-roles/frontend/component", () => ({
  Component: (props: IFixtureReaderProps<ISubjectRoleFixture>) => {
    mockRequireRoleReadAccess();
    const subjectId = props.apiProps?.params?.filters?.and?.find(
      (filter) => filter.column === "subjectId" && filter.method === "eq",
    )?.value;
    return props.children({
      data: mockSubjectRoles.filter(
        (relation) => !subjectId || relation.subjectId === subjectId,
      ),
    });
  },
}));
jest.mock("@sps/rbac/models/role/frontend/component", () => ({
  Component: (props: IFixtureReaderProps<IRoleFixture>) => {
    mockRequireRoleReadAccess();
    const filters = props.apiProps?.params?.filters?.and ?? [];
    const idFilter = filters.find(
      (filter) => filter.column === "id" && filter.method === "inArray",
    )?.value;
    const ids = Array.isArray(idFilter) ? idFilter : undefined;
    const slug = filters.find(
      (filter) => filter.column === "slug" && filter.method === "eq",
    )?.value;
    return props.children({
      data: mockRoles.filter(
        (role) =>
          (!ids || ids.includes(role.id)) && (!slug || role.slug === slug),
      ),
    });
  },
}));
jest.mock("./assets/Dashboard", () => ({
  Component: () => <div>Admin content</div>,
}));
jest.mock("../admin-v2/relations/ClientComponent", () => ({
  AdminRelationsProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("../admin-v2/Component", () => ({
  Component: () => <div>Admin content</div>,
}));

import { usePublicReadPermission } from "@sps/shared-frontend-client-api";
import { PublicReadPermission } from "./access";
import { Component as Admin } from "./ClientComponent";
import { Component as AdminV2 } from "../admin-v2/ClientComponent";

beforeEach(() => {
  jest.clearAllMocks();
  document.cookie = "rbac.subject.jwt=valid-token; path=/";
  mockAuthenticated = true;
  mockSessionPending = false;
  mockSessionFetching = false;
  mockSessionError = undefined;
  mockSubject = { id: "visitor" };
  mockSubjectRoles = [];
  mockAuthorizedSubjects = new Set();
  mockRoles = [
    { id: "admin-role", slug: "admin" },
    { id: "member-role", slug: "member" },
  ];
});

describe.each([
  ["Admin", () => <Admin language="en" />],
  ["AdminV2", () => <AdminV2 url="/admin/host/page" language="ru" />],
] as const)("%s role checks", (_name, view) => {
  it("does not render administration for a visitor, even with an assigned admin role", () => {
    mockAuthenticated = false;
    mockAuthorizedSubjects.add("visitor");
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "admin-role" }];
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
  });

  it("does not render administration when permission is denied", () => {
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "admin-role" }];
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("does not use another Subject's admin assignment or an assigned member role", () => {
    mockAuthorizedSubjects.add("visitor");
    mockSubjectRoles = [
      { subjectId: "visitor", roleId: "member-role" },
      { subjectId: "another-subject", roleId: "admin-role" },
    ];
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
  });

  it("closes administration when the mounted screen changes to a Subject without permission", async () => {
    mockAuthorizedSubjects.add("visitor");
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "admin-role" }];
    render(view());
    expect(await screen.findByText("Admin content")).toBeTruthy();

    act(() => {
      mockSubject = { id: "different-subject" };
      document.cookie = "rbac.subject.jwt=next-token; path=/";
      window.dispatchEvent(new Event("sps-rbac-auth-storage-change"));
    });
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("does not render administration before a Subject exists", () => {
    mockSubject = undefined;
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe("AdminV2 guest routes", () => {
  it("preserves the record ID in an English visitor’s return path", () => {
    mockAuthenticated = false;
    render(<AdminV2 url="/admin/billing/wallet/record-id" language="en" />);

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/en/rbac/subject/authentication/email-and-password?returnTo=%2Fadmin%2Fbilling%2Fwallet%2Frecord-id",
    );
    expect(screen.queryByText("Admin content")).toBeNull();
  });

  it("redirects only after the visitor session has initialized", () => {
    document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
    mockAuthenticated = false;
    render(<AdminV2 url="/admin/host/page" language="ru" />);

    expect(mockRouter.replace).not.toHaveBeenCalled();

    act(() => {
      document.cookie = "rbac.subject.jwt=visitor-token; path=/";
      window.dispatchEvent(new Event("sps-rbac-auth-storage-change"));
    });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/ru/rbac/subject/authentication/email-and-password?returnTo=%2Fadmin%2Fhost%2Fpage",
    );
  });

  it.each(["pending", "refetching", "error"])(
    "does not redirect a visitor while the session is %s",
    (status) => {
      mockAuthenticated = false;
      mockSessionPending = status === "pending";
      mockSessionFetching = status === "refetching";
      mockSessionError =
        status === "error" ? new Error("Unavailable") : undefined;
      render(<AdminV2 url="/admin/host/page" language="ru" />);
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(screen.queryByText("Admin content")).toBeNull();
    },
  );
});

it("retries a failed GET grant for the same saved record without creating it again", async () => {
  const record = { route: "/api/website-builder/widgets", id: "saved" };
  const save = jest.fn(async () => record);
  function Save() {
    const grantPublicRead = usePublicReadPermission();
    return (
      <button
        onClick={async () => {
          await grantPublicRead!(await save());
        }}
      >
        Save
      </button>
    );
  }
  mockCreatePublicReadPermission
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce({ id: record.id });
  render(
    <PublicReadPermission language="ru">
      <Save />
    </PublicReadPermission>,
  );
  await act(async () => screen.getByText("Save").click());
  const [, notice] = mockPermissionError.mock.calls[0];
  expect(notice.action.label).toBe("Повторить");
  await act(async () => notice.action.onClick());
  expect(save).toHaveBeenCalledTimes(1);
  expect(mockCreatePublicReadPermission.mock.calls).toEqual([
    [record],
    [record],
  ]);
  expect(mockPermissionError).toHaveBeenCalledTimes(1);
});
