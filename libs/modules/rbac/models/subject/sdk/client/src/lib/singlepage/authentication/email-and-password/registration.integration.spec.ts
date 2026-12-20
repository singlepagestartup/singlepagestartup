/**
 * @jest-environment jsdom
 *
 * BDD Suite: completing a visitor's email registration through the browser SDK (#280).
 * Given: a guest has an active session when the registration form opens.
 * When: the form requests a code, then submits proof of ownership.
 * Then: only confirmation for the current session can sign the visitor in.
 * Other readers see the new account and diagnostic history contains no secrets.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import {
  api as subjectApi,
  clearAuthenticationTokens,
  persistAuthenticationTokens,
  Provider,
  queryClient,
  readAuthenticationTokens,
} from "@sps/rbac/models/subject/sdk/client";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { globalActionsStore } from "@sps/shared-frontend-client-store";

const registration = route + "/authentication/email-and-password/registration";
const guest = { jwt: "visitor-access", sessionId: "a".repeat(24) };
const login = "visitor@example.test";
const challenge = {
  challengeId: "mail-challenge",
  expiresInSeconds: 600,
  retryAfterSeconds: 60,
};
const proof = {
  login,
  password: "example-password",
  challengeId: challenge.challengeId,
  code: "031502",
};
const issued = { jwt: "account-access", refresh: "legacy-refresh" };
const invalidToken = "Authentication error. Invalid token";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function registrationEvents() {
  const store = globalActionsStore.getState();
  return [registration, registration + "/code"].flatMap(
    (path) => store.getActionsFromStoreByName(path) ?? [],
  );
}

function mountForm(
  post: (path: string, headers: Headers, data: unknown) => Response,
  me?: (headers: Headers) => Response,
) {
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const headers = new Headers(options?.headers);
    if (url.origin === new URL(clientHost).origin) {
      if (
        options?.method === "GET" &&
        url.pathname === route + "/authentication/me" &&
        me
      )
        return me(headers);
      if (options?.method === "POST" && options.body instanceof FormData)
        return post(
          url.pathname,
          headers,
          JSON.parse(String(options.body.get("data"))),
        );
    }
    throw new Error("Unexpected request to " + url.pathname);
  });
  return renderHook(
    () => ({
      request: subjectApi.authenticationEmailAndPasswordRegistrationCode({})
        .mutateAsync,
      confirm: subjectApi.authenticationEmailAndPasswordRegistration({})
        .mutateAsync,
    }),
    { wrapper: Provider },
  ).result;
}

beforeEach(() => {
  persistAuthenticationTokens(guest);
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  globalActionsStore.getState().reset();
  clearAuthenticationTokens();
  localStorage.clear();
  jest.restoreAllMocks();
});

it.each([guest.jwt, issued.jwt])(
  "updates the active session reader after confirmation with %s and keeps secrets out of history",
  async (jwt) => {
    const previous = readAuthenticationTokens();
    let confirmed = false;
    let selector: string | null = null;
    const visitor = { id: "guest-1", authenticated: false };
    const form = mountForm(
      (path, headers, data) => {
        expect(headers.get("Authorization")).toBe("Bearer " + guest.jwt);
        if (path === registration + "/code") {
          expect(data).toEqual({ login });
          return json(202, { data: challenge });
        }
        expect(path).toBe(registration);
        expect(data).toEqual(proof);
        selector = headers.get("X-SPS-Session");
        confirmed = true;
        return json(201, { data: { jwt, refresh: issued.refresh } });
      },
      (headers) => {
        if (
          headers.get("Authorization") !==
          "Bearer " + (confirmed ? jwt : guest.jwt)
        )
          return json(401, { error: invalidToken });
        return json(200, { data: { ...visitor, authenticated: confirmed } });
      },
    );
    const reader = renderHook(() => subjectApi.authenticationMe({}), {
      wrapper: Provider,
    }).result;
    await waitFor(() => expect(reader.current.data).toEqual(visitor));
    await act(async () => {
      await expect(form.current.request({ data: { login } })).resolves.toEqual(
        challenge,
      );
    });
    expect(readAuthenticationTokens()).toEqual(previous);
    expect(reader.current.data).toEqual(visitor);
    expect(registrationEvents()).toEqual([]);

    await act(async () => {
      await expect(form.current.confirm({ data: proof })).resolves.toEqual({
        jwt,
      });
    });
    await waitFor(() =>
      expect(reader.current.data).toEqual({ ...visitor, authenticated: true }),
    );
    expect(selector).toBeTruthy();
    expect(selector).not.toBe(guest.sessionId);
    expect(readAuthenticationTokens()).toMatchObject({
      jwt,
      sessionId: selector,
    });
    expect(registrationEvents()).toMatchObject([
      { type: "mutation", name: registration },
    ]);
    const history = [
      JSON.stringify(globalActionsStore.getState().stores),
      ...Object.values(localStorage),
      ...Object.values(sessionStorage),
    ].join(" ");
    for (const secret of [
      login,
      proof.password,
      proof.challengeId,
      guest.jwt,
      jwt,
      issued.refresh,
    ]) {
      expect(history).not.toContain(secret);
    }
    expect(history).not.toContain(JSON.stringify(proof.code));
  },
);

it("notifies the caller and retries the first code request once without a rejected guest token", async () => {
  const submitted: (string | null)[] = [];
  let rejected = false;
  const form = mountForm((path, headers, data) => {
    expect(path).toBe(registration + "/code");
    expect(data).toEqual({ login });
    expect(headers.get("X-SPS-Consistency")).toBe("1");
    const authorization = headers.get("Authorization");
    submitted.push(authorization);
    if (authorization) return json(401, { error: invalidToken });
    return json(202, { data: challenge });
  });
  await act(async () => {
    await expect(
      form.current.request({
        data: { login },
        onUnauthorized: () => {
          rejected = true;
        },
      }),
    ).resolves.toEqual(challenge);
  });
  expect(submitted).toEqual(["Bearer " + guest.jwt, null]);
  expect(rejected).toBe(true);
  expect(readAuthenticationTokens().jwt).toBeUndefined();
  expect(registrationEvents()).toEqual([]);
});

it.each([
  { data: { login, purpose: "add-password" } as const, error: invalidToken },
  {
    data: { login, previousChallengeId: challenge.challengeId },
    error: invalidToken,
  },
  { data: { login }, error: "Authentication error. Invalid credentials" },
])(
  "preserves the session and refuses an anonymous retry for $data and $error",
  async ({ data, error }) => {
    const previous = readAuthenticationTokens();
    const senders: (string | null)[] = [];
    const form = mountForm((path, headers, submitted) => {
      expect(path).toBe(registration + "/code");
      expect(submitted).toEqual(data);
      senders.push(headers.get("Authorization"));
      return json(401, { error });
    });
    await act(async () => {
      await expect(form.current.request({ data })).rejects.toMatchObject({
        status: 401,
        message: error,
      });
    });
    expect(senders).toEqual(["Bearer " + guest.jwt]);
    expect(registrationEvents()).toEqual([]);
    expect(readAuthenticationTokens()).toEqual(previous);
  },
);

it.each([
  { status: 400, message: "Invalid code" },
  { status: 401, message: invalidToken },
  { status: 409, message: "Account already exists" },
  { status: undefined, message: "Failed to fetch" },
])(
  "keeps the guest session without replaying confirmation after $message",
  async ({ status, message }) => {
    const previous = readAuthenticationTokens();
    const submissions: unknown[] = [];
    const form = mountForm((path, headers, data) => {
      expect(path).toBe(registration);
      expect(headers.get("Authorization")).toBe("Bearer " + guest.jwt);
      submissions.push(data);
      if (!status) throw new TypeError(message);
      return json(status, { error: message });
    });
    await act(async () => {
      await expect(form.current.confirm({ data: proof })).rejects.toMatchObject(
        status ? { status, message } : { name: "TypeError", message },
      );
    });
    expect(submissions).toEqual([proof]);
    expect(readAuthenticationTokens()).toEqual(previous);
    expect(registrationEvents()).toEqual([]);
  },
);

it.each([
  {
    event: "a login in another tab",
    session: { jwt: "new-login", sessionId: "b".repeat(24) },
  },
  { event: "a renewal with the same access token", session: guest },
  { event: "a closed form", session: undefined },
])(
  "discards a late successful confirmation after $event",
  async ({ session }) => {
    const controller = new AbortController();
    let active = readAuthenticationTokens();
    const form = mountForm((path) => {
      expect(path).toBe(registration);
      if (session) {
        persistAuthenticationTokens(session);
        active = readAuthenticationTokens();
      } else {
        controller.abort();
      }
      return json(201, { data: issued });
    });
    await act(async () => {
      const confirmation = form.current.confirm({
        data: proof,
        options: { signal: controller.signal },
      });
      await expect(confirmation).rejects.toMatchObject({
        name: session ? "RegistrationSessionChangedError" : "AbortError",
      });
    });
    expect(readAuthenticationTokens()).toEqual(active);
    expect(registrationEvents()).toEqual([]);
  },
);
