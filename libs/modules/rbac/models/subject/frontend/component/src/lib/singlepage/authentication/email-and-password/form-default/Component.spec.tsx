/**
 * BDD Suite: Password authentication forms.
 * Given: a guest viewing a standalone or embedded form.
 * When: the user signs in or confirms registration.
 * Then: only success updates the session and navigates to the allowed destination.
 * @jest-environment jsdom
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { Cookies, CookiesProvider } from "react-cookie";
import { toast } from "sonner";

const mockRouter = { push: jest.fn(), refresh: jest.fn(), replace: jest.fn() };
let mockPathname =
  "/en/rbac/subject/authentication/email-and-password/registration";
let mockSearch = "";
let mockAuthenticated = false;
function sessionJwt(signature: string) {
  const subject = { id: "visitor", variant: "default" };
  return `header.${btoa(JSON.stringify({ subject })).replace(/=+$/, "")}.${signature}`;
}
let mockIssuedJwt = sessionJwt("account-token");
const mockMe = jest.fn(async (..._args: unknown[]) => ({
  id: "visitor",
  variant: "default",
  authenticated: mockAuthenticated,
}));
const mockChallenge = {
  challengeId: "test-challenge",
  expiresInSeconds: 600,
  retryAfterSeconds: 60,
};
const mockRequestCode = jest.fn(async (..._args: unknown[]) => mockChallenge);
const mockAuthenticate = jest.fn(async (..._args: unknown[]) => {
  mockAuthenticated = true;
  return { jwt: mockIssuedJwt, refresh: "account-refresh" };
});

jest.mock("sonner", () => ({
  toast: { error: jest.fn(), dismiss: jest.fn() },
}));
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockSearch),
}));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href }: any) => <a href={href}>{children}</a>,
}));
jest.mock("react-jwt", () => ({
  useJwt: (token?: string) => ({
    decodedToken: token
      ? { subject: { id: "visitor", variant: "default" } }
      : null,
    isExpired: false,
  }),
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  STALE_TIME: 60_000,
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: jest.requireActual("@sps/shared-frontend-client-utils").cn,
  getLocalizedHref: jest.requireActual("@sps/shared-frontend-client-utils")
    .getLocalizedHref,
  saturateHeaders: () => ({}),
  authorization: { parseJwt: () => ({ exp: 1_900_000_000 }) },
}));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: jest.fn() }) },
}));
jest.mock("@sps/shared-frontend-client-api", () => {
  const { QueryClient } = jest.requireActual("@tanstack/react-query");
  return {
    ...jest.requireActual("@sps/shared-frontend-client-api"),
    subscription: () => () => {},
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    }),
  };
});
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "https://api.example.com",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    authenticationMe: (...args: any[]) => mockMe(...args),
    authenticationEmailAndPasswordRegistration: (...args: any[]) =>
      mockAuthenticate(...args),
    authenticationEmailAndPasswordRegistrationCode: (...args: any[]) =>
      mockRequestCode(...args),
    authenticationEmailAndPasswordAuthentication: (...args: any[]) =>
      mockAuthenticate(...args),
  },
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: ({ children }: any) => children,
  AUTHENTICATION_STORAGE_EVENT: "sps-rbac-auth-storage-change",
  readAuthenticationTokens: jest.requireActual(
    "../../../../../../../../sdk/client/src/lib/singlepage/authentication/persist-authentication-tokens",
  ).readAuthenticationTokens,
  api: {
    authenticationMe: jest.requireActual(
      "../../../../../../../../sdk/client/src/lib/singlepage/authentication/me",
    ).action,
    authenticationEmailAndPasswordRegistration: jest.requireActual(
      "../../../../../../../../sdk/client/src/lib/singlepage/authentication/email-and-password/registration",
    ).action,
    authenticationEmailAndPasswordRegistrationCode: jest.requireActual(
      "../../../../../../../../sdk/client/src/lib/singlepage/authentication/email-and-password/registration",
    ).requestCode,
    authenticationEmailAndPasswordAuthentication: jest.requireActual(
      "../../../../../../../../sdk/client/src/lib/singlepage/authentication/email-and-password/authentication",
    ).action,
    authenticationEmailAndPasswordForgotPassword: () => ({}),
    authenticationEmailAndPasswordResetPassword: () => ({}),
  },
}));
jest.mock("../../me-default/Skeleton", () => ({
  Skeleton: () => <span>Loading session</span>,
}));

import { queryClient } from "@sps/shared-frontend-client-api";
import Client from "../../me-default/client";
import { Component as SubjectClient } from "@sps/shared-frontend-components/singlepage/subject-default/client";
import { Component } from "./Component";
import { Component as PublicForm } from "./index";

const mockRecordApi = {
  findById: () => ({ data: undefined, isLoading: false, refetch: jest.fn() }),
};

beforeAll(() => {
  Object.defineProperty(window, "cookieStore", {
    configurable: true,
    value: { addEventListener: jest.fn(), removeEventListener: jest.fn() },
  });
});

afterAll(() => {
  Reflect.deleteProperty(window, "cookieStore");
});

beforeEach(() => {
  mockSearch = "";
  mockPathname =
    "/en/rbac/subject/authentication/email-and-password/registration";
  queryClient.clear();
  jest.clearAllMocks();
  mockAuthenticated = false;
  mockIssuedJwt = sessionJwt("account-token");
  mockRequestCode.mockReset().mockResolvedValue(mockChallenge);
  document.cookie = `rbac.subject.jwt=${sessionJwt("visitor-token")}; path=/`;
});

it("enables the login form only after React can handle its submission", () => {
  const form = (
    <QueryClientProvider client={queryClient}>
      <CookiesProvider cookies={new Cookies({})}>
        <Component
          isServer={false}
          language="en"
          variant="authentication-email-and-password-form-default"
          mode="authentication"
        />
      </CookiesProvider>
    </QueryClientProvider>
  );
  const container = document.createElement("div");
  document.body.appendChild(container);
  container.innerHTML = renderToString(form);
  const email = container.querySelector<HTMLInputElement>(
    'input[type="email"]',
  )!;
  const password = container.querySelector<HTMLInputElement>(
    'input[type="password"]',
  )!;
  const submit = container.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  )!;
  expect([email.disabled, password.disabled, submit.disabled]).toEqual([
    true,
    true,
    true,
  ]);

  render(form, { container, hydrate: true });
  expect([email.disabled, password.disabled, submit.disabled]).toEqual([
    false,
    false,
    false,
  ]);
});

it.each([
  "authentication",
  "registration",
  "forgot-password",
  "reset-password",
] as const)("retains Russian in %s secondary navigation", (mode) => {
  mockPathname = "/ru/rbac/subject/authentication/email-and-password";
  const view = render(
    <QueryClientProvider client={queryClient}>
      <CookiesProvider cookies={new Cookies({})}>
        <Component
          isServer={false}
          language="ru"
          variant="authentication-email-and-password-form-default"
          mode={mode}
        />
      </CookiesProvider>
    </QueryClientProvider>,
  );
  const hrefs = [...view.container.querySelectorAll("a[href]")].map((link) =>
    link.getAttribute("href")!,
  );
  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs.every((href) => href.startsWith("/ru/"))).toBe(true);
});

afterEach(() => {
  queryClient.clear();
  localStorage.clear();
});

it("renders the registered form entrypoint in its explicitly selected mode", () => {
  render(
    <QueryClientProvider client={queryClient}>
      <PublicForm
        language="en"
        isServer={false}
        variant="authentication-email-and-password-form-default"
        mode="forgot-password"
      />
    </QueryClientProvider>,
  );
  expect(
    screen.getByRole("heading", { name: "Reset your password" }),
  ).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Email" })).toBeTruthy();
  expect(screen.queryByLabelText("Password")).toBeNull();
});

it("keeps registration and recovery in the embedded form", () => {
  const onModeChange = jest.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <PublicForm
        language="en"
        isServer={false}
        variant="authentication-email-and-password-form-default"
        mode="authentication"
        onModeChange={onModeChange}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
  fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
  expect(onModeChange.mock.calls).toEqual([
    ["registration"],
    ["forgot-password"],
  ]);
});

it.each([
  ["authentication", "account-token", "", "/en/"],
  ["registration", "visitor-token", "", "/en/"],
  [
    "registration",
    "account-token",
    "returnTo=/social/chats",
    "/en/social/chats",
  ],
  [
    "authentication",
    "account-token",
    "returnTo=%2Fadmin%2Fhost%2Fpage",
    "/ru/admin/host/page",
  ],
  [
    "authentication",
    "account-token",
    "returnTo=%2Fadmin%2Fbilling%2Fwallet%2Frecord-id",
    "/en/admin/billing/wallet/record-id",
  ],
  ["authentication", "account-token", "returnTo=//attacker.example", "/en/"],
  [
    "authentication",
    "account-token",
    "returnTo=https://attacker.example",
    "/en/",
  ],
  ["authentication", "account-token", "returnTo=/administrator", "/en/"],
  ["authentication", "account-token", "returnTo=/admin/../other", "/en/"],
  [
    "authentication",
    "account-token",
    "returnTo=%2Fadmin%2F%5C%5Cattacker.example",
    "/en/",
  ],
  [
    "authentication",
    "account-token",
    "returnTo=%2Fadmin%2F%252e%252e%2Fother",
    "/en/",
  ],
] as const)(
  "updates mounted account and project readers after %s with %s without a reload",
  async (mode, issuedJwt, search, destination) => {
    const language = destination.startsWith("/ru/") ? "ru" : "en";
    mockSearch = search;
    mockPathname =
      `/${language}/rbac/subject/authentication/email-and-password` +
      (mode === "registration" ? "/registration" : "");
    mockIssuedJwt = sessionJwt(issuedJwt);
    render(
      <QueryClientProvider client={queryClient}>
        <CookiesProvider cookies={new Cookies({})}>
          <Client
            language="en"
            isServer={false}
            variant="authentication-me-default"
          >
            {({ data, authenticated }) =>
              authenticated && data ? (
                <SubjectClient
                  language="en"
                  isServer={false}
                  variant="default"
                  data={data}
                  api={mockRecordApi as any}
                  Component={() => <span>Account menu</span>}
                />
              ) : (
                <span>Guest menu</span>
              )
            }
          </Client>
          <Client
            language="en"
            isServer={false}
            variant="authentication-me-default"
          >
            {({ data, authenticated }) =>
              authenticated && data ? (
                <SubjectClient
                  language="en"
                  isServer={false}
                  variant="default"
                  data={data}
                  api={mockRecordApi as any}
                  Component={() => <input aria-label="Project name" />}
                />
              ) : null
            }
          </Client>
          <Component
            isServer={false}
            language={language}
            variant="authentication-email-and-password-form-default"
            mode={mode}
            successHref="/framework"
          />
        </CookiesProvider>
      </QueryClientProvider>,
    );
    await screen.findByText("Guest menu");
    expect(screen.queryByLabelText("Project name")).toBeNull();

    fireEvent.change(
      screen.getByLabelText(language === "ru" ? "Электронная почта" : "Email"),
      {
        target: { value: "test@example.com" },
      },
    );
    if (mode === "registration") {
      expect(screen.queryByLabelText("Password")).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "Send verification code" }),
      );
      const code = await screen.findByRole("textbox", {
        name: "Verification code",
      });
      expect(document.activeElement).toBe(code);
      expect(mockAuthenticate).not.toHaveBeenCalled();
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(localStorage.getItem("rbac.subject.refresh")).toBeNull();
      expect(screen.getByText("Guest menu")).toBeTruthy();
      fireEvent.change(code, { target: { value: "031 502" } });
      fireEvent.change(screen.getByLabelText("Confirm password"), {
        target: { value: "test-password" },
      });
      fireEvent.click(screen.getByRole("checkbox"));
    }
    fireEvent.change(
      screen.getByLabelText(language === "ru" ? /^Пароль/ : /^Password/),
      {
        target: { value: "test-password" },
      },
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name:
            mode === "registration"
              ? "Create account"
              : language === "ru"
                ? "Войти"
                : "Sign in",
        }),
      );
    });
    if (mode === "registration") {
      expect(mockAuthenticate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            login: "test@example.com",
            password: "test-password",
            challengeId: mockChallenge.challengeId,
            code: "031502",
          },
        }),
      );
    }

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith(destination),
    );
    await screen.findByText("Account menu");
    expect(document.cookie).toContain(`rbac.subject.jwt=${mockIssuedJwt}`);
    expect(screen.getByLabelText("Project name")).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  },
);

function openRegistration(language = "en") {
  render(
    <QueryClientProvider client={queryClient}>
      <PublicForm
        language={language}
        isServer={false}
        variant="authentication-email-and-password-form-default"
        mode="registration"
      />
    </QueryClientProvider>,
  );
}

it("returns focus to email after a delivery error and requests another code", async () => {
  mockRequestCode.mockRejectedValueOnce(
    Object.assign(new Error("Delivery failed"), { status: 500 }),
  );
  openRegistration();

  const email = screen.getByRole("textbox", { name: "Email" });
  fireEvent.change(email, { target: { value: "test@example.com" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  expect((await screen.findByRole("alert")).textContent).toContain(
    "We couldn’t send the code.",
  );
  expect(document.activeElement).toBe(email);
  expect(mockRouter.push).not.toHaveBeenCalled();

  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  expect(
    await screen.findByRole("textbox", { name: "Verification code" }),
  ).toBeTruthy();
  expect(mockRequestCode).toHaveBeenCalledTimes(2);
  expect(mockAuthenticate).not.toHaveBeenCalled();
});

it("shows a rejected code below the submit button and clears the error after a resend", async () => {
  mockRequestCode.mockResolvedValue({ ...mockChallenge, retryAfterSeconds: 0 });
  mockAuthenticate.mockRejectedValueOnce(
    Object.assign(new Error("Invalid code"), { status: 400 }),
  );
  openRegistration();
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "test@example.com" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  const code = await screen.findByLabelText("Verification code");
  fireEvent.change(code, { target: { value: "031502" } });
  for (const label of [/^Password/, "Confirm password"]) {
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: "test-password" },
    });
  }
  fireEvent.click(screen.getByRole("checkbox"));
  const submit = screen.getByRole("button", { name: "Create account" });
  fireEvent.click(submit);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("This code is incorrect or has expired.");
  expect(
    submit.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(code.getAttribute("aria-invalid")).toBe("true");
  expect(code.getAttribute("aria-describedby")).toBe(alert.id);
  expect(document.activeElement).toBe(code);
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(toast.error).toHaveBeenCalledWith(alert.textContent, { id: alert.id });
  expect(mockRouter.push).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
  await waitFor(() => expect((code as HTMLInputElement).readOnly).toBe(false));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(code.hasAttribute("aria-invalid")).toBe(false);
  expect(code.hasAttribute("aria-describedby")).toBe(false);
  expect(toast.dismiss).toHaveBeenCalledWith(alert.id);
});

it("sends and resends in the form language and clears the challenge when the visitor changes", async () => {
  mockRequestCode.mockResolvedValue({ ...mockChallenge, retryAfterSeconds: 0 });
  openRegistration("pt-BR");

  fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
    target: { value: "test@example.com" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Send verification code" }),
  );
  const code = await screen.findByRole("textbox", {
    name: "Verification code",
  });
  expect(mockRequestCode).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: { login: "test@example.com", language: "pt-BR" },
    }),
  );
  fireEvent.change(code, { target: { value: "031502" } });
  fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
  await waitFor(() => {
    expect(mockRequestCode).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: {
          login: "test@example.com",
          previousChallengeId: mockChallenge.challengeId,
          language: "pt-BR",
        },
      }),
    );
    expect((code as HTMLInputElement).value).toBe("");
  });

  await act(async () => {
    document.cookie = "rbac.subject.jwt=another-visitor; path=/";
    window.dispatchEvent(new Event("sps-rbac-auth-storage-change"));
  });
  expect(
    screen.queryByRole("textbox", { name: "Verification code" }),
  ).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain(
    "Your session changed.",
  );
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockAuthenticate).not.toHaveBeenCalled();
});
