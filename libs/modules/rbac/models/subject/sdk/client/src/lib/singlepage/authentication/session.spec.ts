/**
 * @jest-environment jsdom
 *
 * BDD Suite: browser session changes in two tabs.
 * Given: a browser that shares cookies and localStorage with a second tab.
 * When: a session operation finishes before or after a concurrent logout.
 * Then: diagnostics contain no tokens and only the active login can change.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { action as useInit } from "./init";
import { action as useLogin } from "./email-and-password/authentication";
import { action as useRegister } from "./email-and-password/registration";
import { action as useWallet } from "./ethereum-virtual-machine";
import { action as useExchange } from "./oauth/exchange";
import { action as useRefresh } from "./refresh";
import { action as useLogout } from "./logout";
import {
  clearAuthenticationTokens,
  persistAuthenticationTokens,
  readAuthenticationTokens,
} from "./persist-authentication-tokens";

const mockIssue = jest.fn();
const mockLogout = jest.fn();

jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: () => ({}),
  authorization: {
    parseJwt: () => ({ exp: Math.ceil(Date.now() / 1000) + 3600 }),
  },
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "https://api.example.org",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    authenticationInit: (props: unknown) => mockIssue(props),
    authenticationEmailAndPasswordAuthentication: (props: unknown) =>
      mockIssue(props),
    authenticationEmailAndPasswordRegistration: (props: unknown) =>
      mockIssue(props),
    authenticationEthereumVirtualMachine: (props: unknown) => mockIssue(props),
    authenticationOAuthExchange: (props: unknown) => mockIssue(props),
    authenticationRefresh: (props: unknown) => mockIssue(props),
    authenticationLogout: (props: unknown) => mockLogout(props),
  },
}));

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderHook(
    () => {
      const init = useInit({ reactQueryOptions: { enabled: false } });
      const login = useLogin({});
      const register = useRegister({});
      const wallet = useWallet({});
      const exchange = useExchange({});
      const refresh = useRefresh({});
      const logout = useLogout({});
      const data = { login: "test@example.org", password: "sample-password" };
      return {
        init: () => init.refetch({ throwOnError: true }),
        login: () => login.mutateAsync({ data }),
        register: () => register.mutateAsync({ data }),
        wallet: () =>
          wallet.mutateAsync({
            data: { address: "0x11", message: "test", signature: "0x22" },
          }),
        exchange: () => exchange.mutateAsync({}),
        refresh: () => refresh.mutateAsync({}),
        logout: () => logout.mutateAsync({}),
      };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    },
  ).result;
}

const operations = [
  "init",
  "login",
  "register",
  "wallet",
  "exchange",
  "refresh",
] as const;
const tokens = { jwt: "issued-access", refresh: "legacy-secret" };
beforeEach(() => {
  localStorage.clear();
  globalActionsStore.getState().reset();
  mockIssue.mockReset().mockResolvedValue(tokens);
  mockLogout.mockReset().mockResolvedValue({ ok: true });
  persistAuthenticationTokens({ jwt: "initial", sessionId: "a".repeat(24) });
});

it.each(operations)(
  "%s selects a cookie and leaves only metadata in the diagnostic store",
  async (method) => {
    const hooks = mount();
    await act(async () => {
      await hooks.current[method]();
    });
    const request = mockIssue.mock.calls[0][0];
    expect(request.browserSession).toMatch(/^[a-z0-9]{24}$/);
    if (method === "refresh") {
      expect(request.browserSession).toBe("a".repeat(24));
      expect(request.data).toBeUndefined();
    }
    expect(readAuthenticationTokens()).toMatchObject({
      jwt: tokens.jwt,
      sessionId: request.browserSession,
    });
    await act(async () => {
      await hooks.current.logout();
    });
    expect(mockLogout.mock.calls[0][0].browserSession).toBe(
      request.browserSession,
    );
    expect(readAuthenticationTokens().sessionId).toBeUndefined();
    expect(document.cookie).not.toContain("rbac.subject.jwt=");
    expect(sessionStorage.getItem("global-actions-store")).toContain(
      "/authentication/",
    );
    for (const storage of [localStorage, sessionStorage]) {
      expect(JSON.stringify(storage)).not.toMatch(
        /legacy-secret|issued-access|sample-password/,
      );
    }
  },
);

it.each(operations)(
  "%s cannot restore a session after logout in the other tab",
  async (method) => {
    const hooks = mount();
    mockIssue.mockImplementationOnce(async () => {
      clearAuthenticationTokens();
      return tokens;
    });
    await act(async () => {
      await expect(hooks.current[method]()).rejects.toMatchObject({
        name:
          method === "register"
            ? "RegistrationSessionChangedError"
            : "AbortError",
      });
    });
    expect(readAuthenticationTokens().jwt).toBeUndefined();
    expect(readAuthenticationTokens().sessionId).toBeUndefined();
  },
);

it("keeps a second tab's successful renewal when the first request returns 401", async () => {
  const hooks = mount();
  mockIssue.mockImplementationOnce(async ({ onUnauthorized }) => {
    persistAuthenticationTokens({ jwt: "renewed", sessionId: "a".repeat(24) });
    onUnauthorized();
    throw new Error("expired");
  });
  await act(async () => {
    await expect(hooks.current.refresh()).rejects.toThrow("expired");
  });
  expect(readAuthenticationTokens().jwt).toBe("renewed");
});
