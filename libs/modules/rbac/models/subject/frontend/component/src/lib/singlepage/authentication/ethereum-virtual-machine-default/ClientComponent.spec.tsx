/**
 * @jest-environment jsdom
 *
 * BDD Suite: wallet sign-in
 * Given a browser session and an EVM wallet
 * When the active wallet connects or changes during sign-in
 * Then the public API checks the current subject and only the active wallet may sign
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { CookiesProvider } from "react-cookie";
import { Component } from "@sps/rbac/models/subject/frontend/component";
import { queryClient } from "@sps/shared-frontend-client-api";

const mockLoadWallet = jest.fn();
const mockFetch = jest.fn<Promise<Response>, [string, RequestInit]>();
const mockAuthenticate = jest.fn();
const mockSignMessage = jest.fn();
const mockMessage = "Message issued by the server";
const mockNonce = jest.fn().mockResolvedValue({ message: mockMessage });
const mockToastError = jest.fn();
const mockConfig = {};
const mockDecodedJwt = { decodedToken: { subject: { id: "subject-id" } } };
const sessionJwt = `test.${btoa(JSON.stringify(mockDecodedJwt.decodedToken)).replace(/=+$/, "")}.signature`;
const firstAddress = "0x0000000000000000000000000000000000000001";
const secondAddress = "0x0000000000000000000000000000000000000002";
let mockConnection = walletConnection();

function walletConnection(address?: string) {
  return {
    address,
    chainId: 10,
    connector: address ? { uid: "test-connector" } : undefined,
    isConnected: Boolean(address),
    status: address ? "connected" : "disconnected",
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function login() {
  return (
    <CookiesProvider>
      <Component
        isServer={false}
        language="en"
        variant="authentication-ethereum-virtual-machine-default"
      />
    </CookiesProvider>
  );
}

function identities(data: { id: string }[]) {
  return new Response(JSON.stringify({ data }));
}

jest.mock("@sps/rbac/models/subject/frontend/component", () =>
  jest.requireActual("./index"),
);
jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "wallet" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.test",
  API_SERVICE_URL: "https://internal.test",
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: jest.requireActual("@sps/shared-frontend-client-api").Provider,
  api: {
    authenticationEthereumVirtualMachineNonce: () => ({
      mutateAsync: mockNonce,
    }),
    authenticationEthereumVirtualMachine: () => ({
      status: "idle",
      isError: false,
      mutate: mockAuthenticate,
    }),
    authenticationLogout: () => ({ mutate: jest.fn() }),
  },
}));

jest.mock("@sps/shared-frontend-client-web3", () => {
  mockLoadWallet();
  return {
    ethereumVirtualMachine: {
      ConnectWalletButton: () => <button>Connect Wallet</button>,
      WalletProvider: ({ children }: { children: ReactNode }) => children,
    },
  };
});

jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: (props: { children?: unknown }) => (
    <button>{props.children as any}</button>
  ),
  Form: (props: { children?: unknown }) => <>{props.children as any}</>,
}));

jest.mock("react-jwt", () => ({
  useJwt: () => mockDecodedJwt,
}));

jest.mock("wagmi", () => ({
  useConfig: () => mockConfig,
  useConnection: () => mockConnection,
}));

jest.mock("@wagmi/core", () => ({
  disconnect: jest.fn(),
  getConnection: () => mockConnection,
  signMessage: (...args: unknown[]) => mockSignMessage(...args),
}));

jest.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mockToastError(...args) },
}));

beforeEach(() => {
  mockConnection = walletConnection();
  document.cookie = `rbac.subject.jwt=${sessionJwt}; path=/`;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async () => identities([{ id: "relation-id" }]));
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, options) =>
      mockFetch(String(input), options ?? {}),
    );
  mockSignMessage.mockReset();
  mockSignMessage.mockResolvedValue("0xsignature");
  mockNonce.mockClear();
  mockAuthenticate.mockClear();
  mockToastError.mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
  document.cookie = "rbac.subject.jwt=; max-age=0; path=/";
  queryClient.clear();
});

it("loads the wallet on render and looks up identities with session headers after connection", async () => {
  expect(mockLoadWallet).not.toHaveBeenCalled();

  const { rerender } = render(login());
  await screen.findByRole("button", { name: "Connect Wallet" });

  expect(mockLoadWallet).toHaveBeenCalledTimes(1);
  expect(mockFetch).not.toHaveBeenCalled();

  mockConnection = walletConnection(firstAddress);
  rerender(login());

  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  const [url, options] = mockFetch.mock.calls[0];
  const { origin, pathname, searchParams } = new URL(url);
  expect(origin + pathname).toBe(
    "https://public.test/api/rbac/subjects-to-identities",
  );
  expect(options.method ?? "GET").toBe("GET");
  expect(searchParams.get("filters[and][0][column]")).toBe("subjectId");
  expect(searchParams.get("filters[and][0][method]")).toBe("eq");
  expect(searchParams.get("filters[and][0][value]")).toBe("subject-id");
  expect(searchParams.get("filters[and][1][column]")).toBe("variant");
  expect(searchParams.get("filters[and][1][method]")).toBe("notInArray");
  expect(searchParams.get("filters[and][1][value][0]")).toBe(
    "provider-connection",
  );
  expect(searchParams.get("filters[and][1][value][1]")).toBe(
    "provider-connection-history",
  );
  expect(new Headers(options.headers).get("Authorization")).toBe(
    `Bearer ${sessionJwt}`,
  );
  expect(mockNonce).not.toHaveBeenCalled();
  expect(mockSignMessage).not.toHaveBeenCalled();
});

it("reports a denied lookup without requesting a signature", async () => {
  mockConnection = walletConnection(firstAddress);
  mockFetch.mockResolvedValueOnce(new Response("{}", { status: 403 }));

  render(login());

  await waitFor(() => {
    expect(mockToastError).toHaveBeenCalledWith(
      "Unable to check the wallet identity.",
    );
  });
  expect(mockToastError).toHaveBeenCalledTimes(1);
  expect(mockNonce).not.toHaveBeenCalled();
  expect(mockSignMessage).not.toHaveBeenCalled();
  expect(mockAuthenticate).not.toHaveBeenCalled();
});

it.each([
  ["the address changes", secondAddress],
  ["the wallet disconnects", undefined],
])(
  "ignores an empty lookup for the old wallet when %s",
  async (_, nextAddress) => {
    const lookup = deferred<Response>();
    mockFetch.mockReturnValueOnce(lookup.promise);
    mockConnection = walletConnection(firstAddress);
    const { rerender } = render(login());

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockConnection = walletConnection(nextAddress);
    rerender(login());

    await act(async () => lookup.resolve(identities([])));

    expect(mockFetch).toHaveBeenCalledTimes(nextAddress ? 2 : 1);
    expect(mockNonce).not.toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
    expect(mockSignMessage).not.toHaveBeenCalled();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  },
);

it("uses the active address to sign and authenticates after an empty lookup", async () => {
  mockConnection = walletConnection(firstAddress);
  mockFetch.mockResolvedValueOnce(identities([]));

  render(login());

  await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1));
  const message = mockMessage;
  expect(mockNonce).toHaveBeenCalledWith({
    data: { address: firstAddress, purpose: "authentication", chainId: 10 },
  });
  expect(mockSignMessage).toHaveBeenCalledWith(mockConfig, {
    account: firstAddress,
    message,
  });
  expect(mockAuthenticate).toHaveBeenCalledWith({
    data: { address: firstAddress, message, signature: "0xsignature" },
  });
});

it("does not ask a different wallet to sign a pending challenge", async () => {
  const challenge = deferred<{ message: string }>();
  mockConnection = walletConnection(firstAddress);
  mockFetch.mockResolvedValueOnce(identities([]));
  mockNonce.mockReturnValueOnce(challenge.promise);

  render(login());
  await waitFor(() => expect(mockNonce).toHaveBeenCalledTimes(1));
  mockConnection = walletConnection(secondAddress);
  await act(async () => challenge.resolve({ message: mockMessage }));

  expect(mockSignMessage).not.toHaveBeenCalled();
  expect(mockAuthenticate).not.toHaveBeenCalled();
});

it("starts a fresh login when the wallet changes while its message is loading", async () => {
  const first = deferred<{ message: string }>();
  mockConnection = walletConnection(firstAddress);
  mockFetch.mockImplementation(async () => identities([]));
  mockNonce.mockReturnValueOnce(first.promise);
  const { rerender } = render(login());

  await waitFor(() => expect(mockNonce).toHaveBeenCalledTimes(1));
  mockConnection = walletConnection(secondAddress);
  rerender(login());
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
  await act(async () => first.resolve({ message: "First wallet message" }));

  await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1));
  expect(mockNonce).toHaveBeenCalledTimes(2);
  expect(mockSignMessage).toHaveBeenCalledTimes(1);
  expect(mockSignMessage).toHaveBeenCalledWith(mockConfig, {
    account: secondAddress,
    message: mockMessage,
  });
  expect(mockAuthenticate).toHaveBeenCalledWith({
    data: {
      address: secondAddress,
      message: mockMessage,
      signature: "0xsignature",
    },
  });
});

it("ignores a pending signature when Wagmi disconnects before React renders again", async () => {
  const signature = deferred<string>();
  mockConnection = walletConnection(firstAddress);
  mockFetch.mockResolvedValueOnce(identities([]));
  mockSignMessage.mockReturnValueOnce(signature.promise);

  render(login());

  await waitFor(() => expect(mockSignMessage).toHaveBeenCalledTimes(1));
  mockConnection = walletConnection();
  await act(async () => signature.resolve("0xsignature"));

  expect(mockAuthenticate).not.toHaveBeenCalled();
});
