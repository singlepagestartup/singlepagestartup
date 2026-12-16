/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { IModel } from "../../interface";
import { Component } from ".";

const mockLoadWallet = jest.fn();
const mockCreateIdentity = jest.fn();
const mockSignMessage = jest.fn();
const mockMessage = "Message issued by the server";
const mockNonce = jest.fn().mockResolvedValue({ message: mockMessage });
const mockConfig = { name: "connected wallet" };
const mockAddress = "0x0000000000000000000000000000000000000001";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    authenticationEthereumVirtualMachineNonce: () => ({
      mutateAsync: mockNonce,
    }),
    identityCreate: () => ({ status: "idle", mutate: mockCreateIdentity }),
  },
}));

jest.mock("@sps/shared-frontend-client-web3", () => {
  mockLoadWallet();
  return {
    ethereumVirtualMachine: {
      ConnectWalletButton: () => null,
      WalletProvider: ({ children }: { children: ReactNode }) => children,
    },
  };
});

jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(" "),
}));

jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props} />
  ),
  Form: ({ children }: { children: ReactNode }) => children,
}));

jest.mock("wagmi", () => ({
  useConfig: () => mockConfig,
  useConnection: () => ({
    address: mockAddress,
    isConnected: true,
    chainId: 10,
  }),
}));

jest.mock("@wagmi/core", () => ({
  disconnect: jest.fn(),
  getConnection: () => ({
    status: "connected",
    address: mockAddress,
    chainId: 10,
  }),
  signMessage: (...args: unknown[]) => mockSignMessage(...args),
}));

it("loads wallet code on render and signs the attachment with the active config", async () => {
  expect(mockLoadWallet).not.toHaveBeenCalled();
  mockSignMessage.mockResolvedValue("0xsigned");

  render(
    <Component
      variant="identity-create-default"
      language="en"
      isServer={false}
      data={{ id: "subject-id" } as IModel}
    />,
  );

  const attach = await screen.findByRole("button", {
    name: `Attach ${mockAddress}`,
  });
  expect(mockLoadWallet).toHaveBeenCalledTimes(1);

  fireEvent.click(attach);
  await waitFor(() => {
    expect(mockCreateIdentity).toHaveBeenCalledTimes(1);
  });
  const message = mockMessage;
  expect(mockNonce).toHaveBeenCalledWith({
    data: { address: mockAddress, purpose: "link", chainId: 10 },
  });
  expect(mockSignMessage).toHaveBeenCalledWith(mockConfig, {
    account: mockAddress,
    message,
  });
  expect(mockCreateIdentity).toHaveBeenCalledWith({
    id: "subject-id",
    data: {
      address: mockAddress,
      message,
      provider: "ethereum-virtual-machine",
      signature: "0xsigned",
    },
  });
});
