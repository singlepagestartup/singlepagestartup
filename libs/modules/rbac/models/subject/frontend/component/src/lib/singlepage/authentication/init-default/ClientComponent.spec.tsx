/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: rbac authentication init bootstrap.
 *
 * Given: a browser may have access and a public session selector.
 * When: the authentication bootstrap decides whether to init or refresh a session.
 * Then: it waits for persisted state before creating a new anonymous session.
 */

import { render, act } from "@testing-library/react";
import { Component } from "./ClientComponent";

const authenticationRefreshMock = jest.fn();
const authenticationInitMock = jest.fn();
const authenticationMeMock = jest.fn();
const clearAuthenticationTokensMock = jest.fn();
const decodeTokenMock = jest.fn();
const initRefetchMock = jest.fn();
const refreshMutateMock = jest.fn();
const removeLegacyMock = jest.fn();
let sessionId: string | undefined;

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  AUTHENTICATION_STORAGE_EVENT: "sps-rbac-auth-storage-change",
  readAuthenticationTokens: () => ({
    jwt: document.cookie.split("rbac.subject.jwt=")[1],
    sessionId,
    revision: sessionId,
  }),
  removeLegacyAuthenticationStorage: () => removeLegacyMock(),
  api: {
    authenticationRefresh: (...args: unknown[]) =>
      authenticationRefreshMock(...args),
    authenticationInit: (...args: unknown[]) => authenticationInitMock(...args),
    authenticationMe: (...args: unknown[]) => authenticationMeMock(...args),
  },
  clearAuthenticationTokens: (...args: unknown[]) =>
    clearAuthenticationTokensMock(...args),
}));

jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(" "),
}));

const navigation = {
  pathname: "/",
  search: "",
};

jest.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

jest.mock("react-jwt", () => ({
  decodeToken: (...args: unknown[]) => decodeTokenMock(...args),
}));

describe("Given: authentication init bootstrap", () => {
  beforeEach(() => {
    navigation.pathname = "/";
    navigation.search = "";
    document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
    authenticationRefreshMock.mockReset();
    authenticationInitMock.mockReset();
    authenticationMeMock.mockReset().mockReturnValue({ refetch: jest.fn() });
    clearAuthenticationTokensMock.mockReset();
    decodeTokenMock.mockReset();
    initRefetchMock.mockReset();
    refreshMutateMock.mockReset();
    sessionId = undefined;
    removeLegacyMock.mockClear();

    authenticationRefreshMock.mockReturnValue({
      error: null,
      isError: false,
      isPending: false,
      isSuccess: false,
      mutate: refreshMutateMock,
    });
    authenticationInitMock.mockReturnValue({
      isFetching: false,
      isSuccess: false,
      refetch: initRefetchMock,
    });
  });

  /**
   * BDD Scenario: valid JWT cookie preservation.
   *
   * Given: a valid JWT cookie already exists.
   * When: the upgraded client removes old records.
   * Then: the bootstrap keeps the current session and does not call init.
   */
  it("When: a valid JWT cookie exists Then: cleanup does not force a new login", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    document.cookie = "rbac.subject.jwt=valid-jwt; path=/";

    decodeTokenMock.mockImplementation((token: string) => {
      if (token === "valid-jwt") {
        return {
          exp: futureExp,
          subject: {
            id: "subject-1",
          },
        };
      }

      return null;
    });

    render(
      <Component
        language="en"
        variant="authentication-init-default"
        isServer={false}
      />,
    );

    expect(initRefetchMock).not.toHaveBeenCalled();
    expect(refreshMutateMock).not.toHaveBeenCalled();
    expect(clearAuthenticationTokensMock).not.toHaveBeenCalled();
    expect(removeLegacyMock).toHaveBeenCalled();
    expect(authenticationMeMock).toHaveBeenCalledWith({
      subjectId: "subject-1",
      reactQueryOptions: { enabled: true, retry: false },
    });
  });

  /**
   * BDD Scenario: missing JWT recovery.
   *
   * Given: the JWT cookie is missing but a session selector exists.
   * When: the bootstrap evaluates persisted auth state.
   * Then: it refreshes the JWT instead of creating a new session.
   */
  it("When: JWT is missing and a session selector exists Then: refresh is called instead of init", () => {
    sessionId = "selected";
    render(
      <Component
        language="en"
        variant="authentication-init-default"
        isServer={false}
      />,
    );

    expect(refreshMutateMock).toHaveBeenCalledWith({});
    expect(initRefetchMock).not.toHaveBeenCalled();
    expect(clearAuthenticationTokensMock).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: anonymous session creation.
   *
   * Given: no JWT cookie and no session selector exist.
   * When: the bootstrap evaluates persisted auth state after hydration.
   * Then: it creates a new anonymous session through init.
   */
  it("When: no persisted auth exists Then: init is called", () => {
    render(
      <Component
        language="en"
        variant="authentication-init-default"
        isServer={false}
      />,
    );

    expect(initRefetchMock).toHaveBeenCalledTimes(1);
    expect(refreshMutateMock).not.toHaveBeenCalled();
    expect(clearAuthenticationTokensMock).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: a browser landing from the OAuth callback.
   *
   * Given: the callback marked the landing URL and left the exchange code in an
   * HttpOnly cookie, so no code is visible to the page.
   * When: the bootstrap renders on the sign-in page.
   * Then: it starts no anonymous session, leaving the exchange to issue one.
   */
  it("When: the landing URL carries the OAuth exchange marker Then: init is not called", () => {
    navigation.pathname = "/rbac/subject/authentication/select-method";
    navigation.search = "?oauthExchange=google";

    render(
      <Component
        language="en"
        variant="authentication-init-default"
        isServer={false}
      />,
    );

    expect(initRefetchMock).not.toHaveBeenCalled();
    expect(refreshMutateMock).not.toHaveBeenCalled();
  });

  it("initializes a guest once when renewal is rejected and the selector disappears", () => {
    sessionId = "lost";
    render(
      <Component
        language="en"
        variant="authentication-init-default"
        isServer={false}
      />,
    );
    sessionId = undefined;
    act(() => {
      window.dispatchEvent(new Event("sps-rbac-auth-storage-change"));
    });
    expect(refreshMutateMock).toHaveBeenCalledTimes(1);
    expect(initRefetchMock).toHaveBeenCalledTimes(1);
  });
});
