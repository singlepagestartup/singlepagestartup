/** @jest-environment jsdom */
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { IProps as ISubjectClientProps } from "@sps/rbac/models/subject/sdk/client";
import type { IModel as ISubject } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IRole } from "@sps/rbac/models/role/sdk/model";
import type { IModel as ISubjectRole } from "@sps/rbac/relations/subjects-to-roles/sdk/model";
import type { Component as RbacModuleSubject } from "@sps/rbac/models/subject/frontend/component";
import type { IFindProps } from "@sps/shared-frontend-api";

type ISubjectFixture = Pick<ISubject, "id">;
type IRoleFixture = Pick<IRole, "id" | "slug">;
type ISubjectRoleFixture = Pick<ISubjectRole, "subjectId" | "roleId">;
type IAuthorizationProps = Extract<
  Parameters<typeof RbacModuleSubject>[0],
  { variant: "authentication-is-authorized-wrapper-default" }
>;
type ISubjectReaderProps = Extract<
  Parameters<typeof RbacModuleSubject>[0],
  { variant: "authentication-me-default" }
>;

interface IFixtureReaderProps<T> {
  apiProps?: { params?: IFindProps["params"] };
  children: (result: { data: T[] }) => ReactNode;
}

jest.mock("client-only", () => ({}), { virtual: true });
const mockRoleReader = jest.fn();
const mockSubjectRoleReader = jest.fn();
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
const mockAuthorization = jest.fn();
const mockAdminContent = jest.fn();
const mockLoadDashboard = jest.fn();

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
  api: {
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
    authenticationIsAuthorized: (
      props: ISubjectClientProps["IAuthenticationIsAuthorizedProps"],
    ) => {
      mockAuthorization(props);
      const subjectId = props.reactQueryOptions?.queryKey?.[1];
      const authorized =
        typeof subjectId === "string" && mockAuthorizedSubjects.has(subjectId);
      return {
        data: authorized ? { ok: true } : undefined,
        isError: !authorized,
      };
    },
  },
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (props: ISubjectReaderProps | IAuthorizationProps) => {
    if (props.variant === "authentication-is-authorized-wrapper-default") {
      const Authorized = jest.requireActual(
        "../../../../../libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/is-authorized-wrapper-default/client",
      ).default;
      return <Authorized {...props} />;
    }
    const Reader = jest.requireActual(
      "../../../../../libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/me-default/client",
    ).default;
    return <Reader {...props} />;
  },
}));
jest.mock("@sps/rbac/relations/subjects-to-roles/frontend/component", () => ({
  Component: (props: IFixtureReaderProps<ISubjectRoleFixture>) => {
    mockSubjectRoleReader(props);
    const subjectId = props.apiProps?.params?.filters?.and?.find(
      (filter) => filter.column === "subjectId",
    )?.value;
    return props.children({
      data: mockSubjectRoles.filter(
        (relation) => relation.subjectId === subjectId,
      ),
    });
  },
}));
jest.mock("@sps/rbac/models/role/frontend/component", () => ({
  Component: (props: IFixtureReaderProps<IRoleFixture>) => {
    mockRoleReader(props);
    const filters = props.apiProps?.params?.filters?.and ?? [];
    const idFilter = filters.find((filter) => filter.column === "id")?.value;
    const ids = Array.isArray(idFilter) ? idFilter : undefined;
    const slug = filters.find((filter) => filter.column === "slug")?.value;
    return props.children({
      data: mockRoles.filter(
        (role) =>
          (!ids || ids.includes(role.id)) && (!slug || role.slug === slug),
      ),
    });
  },
}));
jest.mock("./assets/Dashboard", () => {
  mockLoadDashboard();
  return { Component: () => <div>Admin content</div> };
});
jest.mock("../admin-v2/Component", () => ({
  Component: (props: unknown) => {
    mockAdminContent(props);
    return <div>Admin content</div>;
  },
}));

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
] as const)("%s role checks", (name, view) => {
  it("does not check admin permissions for a visitor with a valid Subject session", () => {
    mockAuthenticated = false;
    render(view());
    expect(mockAuthorization).not.toHaveBeenCalled();
    expect(mockSubjectRoleReader).not.toHaveBeenCalled();
    expect(mockRoleReader).not.toHaveBeenCalled();
    if (name === "AdminV2") {
      expect(mockRouter.replace).toHaveBeenCalledWith(
        "/ru/rbac/subject/authentication/email-and-password?returnTo=%2Fadmin%2Fhost%2Fpage",
      );
    }
  });

  it("does not request protected role records for an anonymous Subject", () => {
    render(view());
    expect(mockSubjectRoleReader).not.toHaveBeenCalled();
    expect(mockRoleReader).not.toHaveBeenCalled();
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockAdminContent).not.toHaveBeenCalled();
    expect(mockLoadDashboard).not.toHaveBeenCalled();
  });

  it("does not show admin controls for an ordinary member", () => {
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "member-role" }];
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRoleReader).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("limits role records to the authorized Subject's assignments", () => {
    mockAuthorizedSubjects.add("visitor");
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "member-role" }];
    render(view());
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRoleReader.mock.calls[0][0].apiProps.params.filters.and).toEqual(
      [
        { column: "id", method: "inArray", value: ["member-role"] },
        { column: "slug", method: "eq", value: "admin" },
      ],
    );
  });

  it("preserves admin access and stops role reads after logout", async () => {
    mockAuthorizedSubjects.add("visitor");
    mockSubjectRoles = [{ subjectId: "visitor", roleId: "admin-role" }];
    const { rerender } = render(view());
    expect(await screen.findByText("Admin content")).toBeTruthy();
    if (name === "Admin") {
      expect(mockLoadDashboard).toHaveBeenCalledTimes(1);
    }
    if (mockAdminContent.mock.calls.length) {
      expect(mockAdminContent).toHaveBeenLastCalledWith({
        isServer: false,
        url: "/admin/host/page",
        language: "ru",
        className: undefined,
        billingHref: "/ru/admin/billing",
        executionListHref: "/ru/admin/rbac/execution",
        executionHref: expect.any(Function),
        transactionHref: expect.any(Function),
        walletHref: expect.any(Function),
        storeWalletAssignmentsHref: expect.any(Function),
      });
      const content = mockAdminContent.mock.calls.at(-1)![0];
      expect(content.walletHref("a/b")).toBe("/ru/admin/billing/wallet/a%2Fb");
      expect(content.transactionHref("a/b")).toBe(
        "/ru/admin/billing/transaction/a%2Fb",
      );
      expect(content.executionHref("a/b")).toBe(
        "/ru/admin/rbac/execution/a%2Fb",
      );
      expect(content.storeWalletAssignmentsHref("some/store")).toBe(
        "/ru/ecommerce/stores/some%2Fstore/settings",
      );
    }

    mockRoleReader.mockClear();
    mockSubject = { id: "anonymous-after-logout" };
    rerender(view());
    expect(mockRoleReader).not.toHaveBeenCalled();
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockAuthorization.mock.calls.at(-1)?.[0]).toMatchObject({
      params: { permission: { route: "/api/rbac/roles", method: "GET" } },
      mute: true,
      reactQueryOptions: {
        queryKey: [
          "/api/rbac/subjects/authentication/is-authorized",
          "anonymous-after-logout",
          { route: "/api/rbac/roles", method: "GET", type: "HTTP" },
        ],
        retry: false,
      },
    });
  });

  it("does not query roles or assignments before a Subject exists", () => {
    mockSubject = undefined;
    render(view());
    expect(mockSubjectRoleReader).not.toHaveBeenCalled();
    expect(mockRoleReader).not.toHaveBeenCalled();
    expect(screen.queryByText("Admin content")).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe("AdminV2 guest routes", () => {
  it("redirects an English visitor to sign-in with the original admin path", () => {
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
    expect(mockAuthorization).not.toHaveBeenCalled();

    act(() => {
      document.cookie = "rbac.subject.jwt=visitor-token; path=/";
      window.dispatchEvent(new Event("sps-rbac-auth-storage-change"));
    });

    expect(mockRouter.replace).toHaveBeenCalledWith(
      "/ru/rbac/subject/authentication/email-and-password?returnTo=%2Fadmin%2Fhost%2Fpage",
    );
    expect(mockAuthorization).not.toHaveBeenCalled();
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
      expect(mockAuthorization).not.toHaveBeenCalled();
      expect(screen.queryByText("Admin content")).toBeNull();
    },
  );
});
