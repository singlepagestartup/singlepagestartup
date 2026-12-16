/**
 * BDD Suite: Linking sign-in methods from settings.
 * Given: an owner signed in with Google or a password.
 * When: the owner adds the other sign-in method.
 * Then: the form submits the matching proof of address ownership.
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LinkSignInMethods } from "./LinkSignInMethods";

const mockRequestPassword = jest.fn();
const mockFinishPassword = jest.fn();
const mockRequestEmail = jest.fn();
const mockVerifyEmail = jest.fn();
const mockStartGoogle = jest.fn();
const mockChanged = jest.fn();
let mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  usePathname: () => "/en/rbac/subjects/settings",
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    authenticationEmailAndPasswordRegistrationCode: () => ({
      mutateAsync: mockRequestPassword,
    }),
    authenticationEmailAndPasswordRegistration: () => ({
      mutateAsync: mockFinishPassword,
    }),
    identityChangeEmailRequest: () => ({ mutateAsync: mockRequestEmail }),
    identityChangeEmailVerify: () => ({ mutateAsync: mockVerifyEmail }),
    authenticationOAuthStart: () => ({ mutateAsync: mockStartGoogle }),
  },
}));

const google = {
  id: "google-account",
  provider: "oauth_google",
  email: "reader@example.com",
} as const;
const password = {
  id: "password-account",
  provider: "email_and_password",
  email: "reader@example.com",
} as const;
const challenge = { challengeId: "challenge", expiresInSeconds: 600 };

beforeEach(() => {
  jest.resetAllMocks();
  mockSearchParams = new URLSearchParams();
  mockRequestPassword.mockResolvedValue({
    ...challenge,
    retryAfterSeconds: 60,
  });
  mockRequestEmail.mockResolvedValue(challenge);
  window.history.replaceState(null, "", "/en/rbac/subjects/settings");
});

function example(
  ...identities: React.ComponentProps<typeof LinkSignInMethods>["identities"]
) {
  render(
    <LinkSignInMethods
      subjectId="owner"
      identities={identities}
      language="pt-BR"
      onChanged={mockChanged}
    />,
  );
}

async function submitCode() {
  const input = (await screen.findByLabelText(
    "Verification code",
  )) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "123456" } });
  fireEvent.submit(input.form!);
}

it("adds a password to the linked Google address after the owner enters the code", async () => {
  mockRequestPassword.mockResolvedValue({ ...challenge, retryAfterSeconds: 0 });
  example(google);
  fireEvent.click(screen.getByRole("button", { name: "Add a password" }));
  fireEvent.click(screen.getByRole("button", { name: "Send code" }));
  await screen.findByLabelText("Verification code");
  expect(mockRequestPassword).toHaveBeenCalledWith({
    data: {
      login: "reader@example.com",
      purpose: "add-password",
      previousChallengeId: undefined,
      language: "pt-BR",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
  await waitFor(() => {
    expect(mockRequestPassword).toHaveBeenLastCalledWith({
      data: {
        login: "reader@example.com",
        purpose: "add-password",
        previousChallengeId: challenge.challengeId,
        language: "pt-BR",
      },
    });
  });
  expect(mockFinishPassword).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: "example-password" },
  });
  fireEvent.change(screen.getByLabelText("Repeat password"), {
    target: { value: "example-password" },
  });
  await submitCode();
  expect((await screen.findByRole("status")).textContent).toContain(
    "Password added",
  );
  expect(mockFinishPassword).toHaveBeenCalledWith({
    data: {
      login: "reader@example.com",
      purpose: "add-password",
      challengeId: "challenge",
      code: "123456",
      password: "example-password",
    },
  });
  expect(mockChanged).toHaveBeenCalledTimes(1);
});

it("starts Google linking with proof of the current password address and the settings return path", async () => {
  mockVerifyEmail.mockResolvedValue({
    stage: "current-verified",
    verificationId: "proof",
  });
  mockStartGoogle.mockRejectedValue(new Error("Provider unavailable"));

  example(password);
  fireEvent.click(screen.getByRole("button", { name: "Connect Google" }));
  fireEvent.click(screen.getByRole("button", { name: "Send code" }));
  await screen.findByLabelText("Verification code");
  expect(mockRequestEmail).toHaveBeenCalledWith({
    id: "owner",
    identityId: password.id,
    data: { language: "pt-BR" },
  });
  expect(mockStartGoogle).not.toHaveBeenCalled();
  await submitCode();

  await waitFor(() => {
    expect(mockStartGoogle).toHaveBeenCalledWith({
      provider: "google",
      data: {
        flow: "link",
        redirectTo: "/en/rbac/subjects/settings",
        identityId: password.id,
        verificationId: "proof",
      },
    });
  });
  expect(mockVerifyEmail).toHaveBeenCalledWith({
    id: "owner",
    identityId: password.id,
    data: { challengeId: "challenge", code: "123456" },
  });
  expect(mockFinishPassword).not.toHaveBeenCalled();
});

it("offers recovery after an OAuth conflict and avoids duplicate linking actions", () => {
  mockSearchParams.set("oauthError", "oauth_identity_already_linked");
  example(google, password);

  expect(screen.getByRole("alert").textContent).toContain(
    "Sign in with your existing method",
  );
  expect(
    screen.getByRole("link", { name: "Recover access" }).getAttribute("href"),
  ).toBe("/en/rbac/subject/authentication/email-and-password/forgot-password");
  expect(screen.queryByRole("button", { name: "Add a password" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Connect Google" })).toBeNull();
});
