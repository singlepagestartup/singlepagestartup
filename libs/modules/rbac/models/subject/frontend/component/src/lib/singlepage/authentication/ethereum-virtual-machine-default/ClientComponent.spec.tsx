/**
 * @jest-environment jsdom
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import { Suspense, type ReactNode } from "react";
import { Component } from "./ClientComponent";

const mockLoadWallet = jest.fn();
const mockFindIdentities = jest.fn();
const mockAuthenticate = jest.fn();
const mockSignMessage = jest.fn();
const mockMessage = "Message issued by the server";
const mockNonce = jest.fn().mockResolvedValue({ message: mockMessage });
const mockToastError = jest.fn();
const mockConfig = {};
const sessionHeaders = { Authorization: "Bearer session-jwt" };
const mockDecodedJwt = { decodedToken: { subject: { id: "subject-id" } } };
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
    <Suspense fallback={<p>Loading wallet</p>}>
      <Component
        isServer={false}
        language="en"
        variant="authentication-ethereum-virtual-machine-default"
      />
    </Suspense>
  );
}

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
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

jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/server", () => ({
  api: {
    find: (...args: unknown[]) => mockFindIdentities(...args),
  },
}));

jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(" "),
  saturateHeaders: () => sessionHeaders,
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

jest.mock("react-cookie", () => ({
  useCookies: () => [{ "rbac.subject.jwt": "session-jwt" }],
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
  mockFindIdentities.mockReset();
  mockFindIdentities.mockResolvedValue([{ id: "relation-id" }]);
  mockSignMessage.mockReset();
  mockSignMessage.mockResolvedValue("0xsignature");
  mockNonce.mockClear();
  mockAuthenticate.mockClear();
  mockToastError.mockClear();
});

it("loads the wallet on render and looks up identities with session headers after connection", async () => {
  expect(mockLoadWallet).not.toHaveBeenCalled();

  const { rerender } = render(login());
  await screen.findByRole("button", { name: "Connect Wallet" });

  expect(mockLoadWallet).toHaveBeenCalledTimes(1);
  expect(mockFindIdentities).not.toHaveBeenCalled();

  mockConnection = walletConnection(firstAddress);
  rerender(login());

  expect(mockFindIdentities).toHaveBeenCalledTimes(1);
  expect(mockFindIdentities).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "subjectId", method: "eq", value: "subject-id" }],
      },
    },
    options: { headers: sessionHeaders },
  });
  expect(mockSignMessage).not.toHaveBeenCalled();
});

it("reports a denied lookup without requesting a signature", async () => {
  mockConnection = walletConnection(firstAddress);
  mockFindIdentities.mockRejectedValueOnce(new Error("Permission error"));

  render(login());

  await waitFor(() => {
    expect(mockToastError).toHaveBeenCalledWith(
      "Unable to check the wallet identity.",
    );
  });
  expect(mockSignMessage).not.toHaveBeenCalled();
  expect(mockAuthenticate).not.toHaveBeenCalled();
});

it.each([
  ["the address changes", secondAddress],
  ["the wallet disconnects", undefined],
])(
  "ignores an empty lookup for the old wallet when %s",
  async (_, nextAddress) => {
    const lookup = deferred<[]>();
    mockFindIdentities.mockReturnValueOnce(lookup.promise);
    mockConnection = walletConnection(firstAddress);
    const { rerender } = render(login());

    expect(mockFindIdentities).toHaveBeenCalledTimes(1);
    mockConnection = walletConnection(nextAddress);
    rerender(login());

    await act(async () => lookup.resolve([]));

    expect(mockFindIdentities).toHaveBeenCalledTimes(nextAddress ? 2 : 1);
    expect(mockSignMessage).not.toHaveBeenCalled();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  },
);

it("uses the active address to sign and authenticates after an empty lookup", async () => {
  mockConnection = walletConnection(firstAddress);
  mockFindIdentities.mockResolvedValueOnce([]);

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
  mockFindIdentities.mockResolvedValueOnce([]);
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
  mockFindIdentities.mockResolvedValue([]);
  mockNonce.mockReturnValueOnce(first.promise);
  const { rerender } = render(login());

  await waitFor(() => expect(mockNonce).toHaveBeenCalledTimes(1));
  mockConnection = walletConnection(secondAddress);
  rerender(login());
  await waitFor(() => expect(mockFindIdentities).toHaveBeenCalledTimes(2));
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
  mockFindIdentities.mockResolvedValueOnce([]);
  mockSignMessage.mockReturnValueOnce(signature.promise);

  render(login());

  await waitFor(() => expect(mockSignMessage).toHaveBeenCalledTimes(1));
  mockConnection = walletConnection();
  await act(async () => signature.resolve("0xsignature"));

  expect(mockAuthenticate).not.toHaveBeenCalled();
});
