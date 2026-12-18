/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: persistAuthenticationTokens.
 *
 * Given: browser storage, JWT parsing, and cookie writes are controlled by test doubles.
 * When: authentication tokens are persisted after init or refresh.
 * Then: only the public selector is stored and access expires with its JWT.
 */

const cookiesSetMock = jest.fn();
const cookiesGetMock = jest.fn();
const cookiesRemoveMock = jest.fn();
const parseJwtMock = jest.fn();
const dispatchEventMock = jest.fn();

jest.mock("js-cookie", () => ({
  __esModule: true,
  default: {
    set: (...args: unknown[]) => cookiesSetMock(...args),
    get: (...args: unknown[]) => cookiesGetMock(...args),
    remove: (...args: unknown[]) => cookiesRemoveMock(...args),
  },
}));

jest.mock("@sps/shared-frontend-client-utils", () => ({
  authorization: {
    parseJwt: (...args: unknown[]) => parseJwtMock(...args),
  },
}));

import {
  AUTHENTICATION_STORAGE_EVENT,
  clearAuthenticationTokens,
  clearRejectedAccessToken,
  removeLegacyAuthenticationStorage,
  persistAuthenticationTokens,
  readAuthenticationTokens,
} from "./persist-authentication-tokens";

describe("Given: authentication tokens persistence", () => {
  const originalDispatchEvent = window.dispatchEvent;

  beforeAll(() => {
    window.dispatchEvent = dispatchEventMock as typeof window.dispatchEvent;
  });

  afterAll(() => {
    window.dispatchEvent = originalDispatchEvent;
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    cookiesSetMock.mockReset();
    cookiesGetMock.mockReset();
    cookiesRemoveMock.mockReset();
    parseJwtMock.mockReset();
    dispatchEventMock.mockReset();
  });

  it("drops the rejected access token and keeps the session selector for one recovery attempt", () => {
    cookiesGetMock.mockReturnValue("old-access");
    localStorage.setItem("rbac.subject.session", "old-selector");
    clearRejectedAccessToken("Bearer old-access");
    expect(cookiesRemoveMock).toHaveBeenCalledWith("rbac.subject.jwt", {
      path: "/",
    });
    expect(readAuthenticationTokens().sessionId).toBe("old-selector");
    expect(dispatchEventMock).toHaveBeenCalledTimes(1);
  });

  it("ignores a late rejection after a new sign-in", () => {
    cookiesGetMock.mockReturnValue("new-access");
    localStorage.setItem("rbac.subject.session", "new-selector");
    clearRejectedAccessToken("Bearer old-access");
    clearAuthenticationTokens({ revision: "old-selector" });
    expect(readAuthenticationTokens().sessionId).toBe("new-selector");
    expect(cookiesRemoveMock).not.toHaveBeenCalled();
    expect(dispatchEventMock).not.toHaveBeenCalled();
  });

  it("finishes recovery when the current session selector is also rejected", () => {
    localStorage.setItem("rbac.subject.session", "old-selector");
    clearAuthenticationTokens({ revision: "old-selector" });
    expect(readAuthenticationTokens().sessionId).toBeUndefined();
    expect(dispatchEventMock).toHaveBeenCalledTimes(1);
  });

  it("does not apply an earlier background response after sign-in", () => {
    const previous = readAuthenticationTokens();
    persistAuthenticationTokens({
      jwt: "new-access",
      sessionId: "new-selector",
    });
    persistAuthenticationTokens(
      { jwt: "old-access", sessionId: "old-selector" },
      previous,
    );
    expect(readAuthenticationTokens().sessionId).toBe("new-selector");
    expect(cookiesSetMock).toHaveBeenCalledTimes(1);
  });

  it("When: JWT contains exp Then: cookie is persisted with matching expiration", () => {
    parseJwtMock.mockReturnValue({
      exp: 1_800_000_000,
    });

    persistAuthenticationTokens({
      jwt: "valid.jwt.token",
      sessionId: "public-selector",
    });

    expect(readAuthenticationTokens().sessionId).toBe("public-selector");
    expect(cookiesSetMock).toHaveBeenCalledWith(
      "rbac.subject.jwt",
      "valid.jwt.token",
      expect.objectContaining({
        path: "/",
        sameSite: "strict",
        expires: new Date(1_800_000_000 * 1000),
      }),
    );
    expect(dispatchEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: AUTHENTICATION_STORAGE_EVENT,
      }),
    );
  });

  it("When: JWT parsing fails Then: cookie is still persisted without expires override", () => {
    parseJwtMock.mockImplementation(() => {
      throw new Error("Invalid token");
    });

    persistAuthenticationTokens({
      jwt: "broken.jwt.token",
      sessionId: "public-selector",
    });

    expect(readAuthenticationTokens().sessionId).toBe("public-selector");
    expect(cookiesSetMock).toHaveBeenCalledWith(
      "rbac.subject.jwt",
      "broken.jwt.token",
      expect.objectContaining({
        path: "/",
        sameSite: "strict",
      }),
    );
    expect(cookiesSetMock.mock.calls[0]?.[2]).not.toHaveProperty("expires");
  });

  it("When: auth state is cleared Then: cookie and session selector are removed and event is emitted", () => {
    localStorage.setItem("rbac.subject.session", "public-selector");

    clearAuthenticationTokens();

    expect(readAuthenticationTokens().sessionId).toBeUndefined();
    expect(cookiesRemoveMock).toHaveBeenCalledWith("rbac.subject.jwt", {
      path: "/",
    });
    expect(cookiesRemoveMock).toHaveBeenCalledWith("rbac.subject.jwt");
    expect(dispatchEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: AUTHENTICATION_STORAGE_EVENT,
      }),
    );
  });

  it("removes old diagnostic copies without touching unrelated data or access", () => {
    localStorage.setItem("rbac.subject.refresh", "legacy");
    sessionStorage.setItem(
      "global-actions-store",
      JSON.stringify({ result: { jwt: "access", refresh: "legacy" } }),
    );
    sessionStorage.setItem("unrelated", "keep");
    removeLegacyAuthenticationStorage();
    expect(localStorage.getItem("rbac.subject.refresh")).toBeNull();
    expect(sessionStorage.getItem("global-actions-store")).toBeNull();
    expect(sessionStorage.getItem("unrelated")).toBe("keep");
    expect(cookiesRemoveMock).not.toHaveBeenCalled();
  });

  it("retains diagnostic metadata without a credential", () => {
    sessionStorage.setItem("global-actions-store", '{"name":"refresh"}');
    removeLegacyAuthenticationStorage();
    expect(sessionStorage.getItem("global-actions-store")).toBe(
      '{"name":"refresh"}',
    );
  });

  it("drops a delayed success even when logout leaves an empty state", () => {
    const initial = readAuthenticationTokens();
    clearAuthenticationTokens();
    expect(
      persistAuthenticationTokens({ jwt: "stale", sessionId: "old" }, initial),
    ).toBe(false);
    expect(cookiesSetMock).not.toHaveBeenCalled();
  });
});
