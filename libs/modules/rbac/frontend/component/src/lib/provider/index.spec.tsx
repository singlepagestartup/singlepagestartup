/**
 * @jest-environment jsdom
 */

import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { Suspense, useContext, useEffect, type ReactNode } from "react";
import { WagmiContext } from "wagmi";
import { Provider } from ".";

const mockDefaultConfig = { name: "default" };
const mockExternalConfig = { name: "external" };
const mockCreateConfig = jest.fn(() => mockDefaultConfig);
const mockWalletConnect = jest.fn();
const mockWagmiProvider = jest.fn();

jest.mock("@sps/shared-ui-shadcn", () => ({}));
jest.mock("@sps/shared-utils", () => ({ WALLET_CONNECT_PROJECT_ID: "" }));
jest.mock("wagmi/chains", () => ({
  mainnet: { id: 1 },
  sepolia: { id: 11155111 },
}));
jest.mock("wagmi/connectors/injected", () => ({ injected: () => ({}) }));
jest.mock("wagmi/connectors/safe", () => ({ safe: () => ({}) }));
jest.mock("wagmi/connectors/walletConnect", () => ({
  walletConnect: () => mockWalletConnect(),
}));
jest.mock("wagmi", () => {
  const { createContext } = jest.requireActual<typeof import("react")>("react");
  const context = createContext<unknown>(undefined);

  return {
    WagmiContext: context,
    WagmiProvider: ({
      children,
      config,
    }: {
      children: ReactNode;
      config: unknown;
    }) => {
      mockWagmiProvider(config);
      return <context.Provider value={config}>{children}</context.Provider>;
    },
    createConfig: () => mockCreateConfig(),
    http: jest.fn(),
    serialize: JSON.stringify,
    deserialize: JSON.parse,
  };
});

it("initializes the wallet on demand and mounts children once under its providers", async () => {
  expect(mockCreateConfig).not.toHaveBeenCalled();
  const mounted = jest.fn();

  function Child() {
    const config = useContext(WagmiContext);
    const queryClient = useQueryClient();

    useEffect(() => {
      mounted(config, queryClient);
    }, [config, queryClient]);

    return <p>Wallet ready</p>;
  }

  render(
    <Suspense fallback={<p>Loading</p>}>
      <Provider language="en">
        <Child />
      </Provider>
    </Suspense>,
  );

  await screen.findByText("Wallet ready");
  expect(mockCreateConfig).toHaveBeenCalledTimes(1);
  expect(mockWalletConnect).not.toHaveBeenCalled();
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(mounted).toHaveBeenCalledWith(
    mockDefaultConfig,
    expect.any(QueryClient),
  );
});

it("reuses the SDK query client and the external wallet when present", async () => {
  const { ethereumVirtualMachine } =
    await import("@sps/shared-frontend-client-web3");
  const queryClient = new QueryClient();
  const observed = jest.fn();

  function Child() {
    observed(useContext(WagmiContext), useQueryClient());
    return null;
  }

  const { rerender } = render(
    <QueryClientProvider client={queryClient}>
      <ethereumVirtualMachine.WalletProvider>
        <Child />
      </ethereumVirtualMachine.WalletProvider>
    </QueryClientProvider>,
  );

  expect(observed).toHaveBeenLastCalledWith(mockDefaultConfig, queryClient);
  mockWagmiProvider.mockClear();

  rerender(
    <QueryClientProvider client={queryClient}>
      <WagmiContext.Provider value={mockExternalConfig as never}>
        <ethereumVirtualMachine.WalletProvider>
          <Child />
        </ethereumVirtualMachine.WalletProvider>
      </WagmiContext.Provider>
    </QueryClientProvider>,
  );

  expect(observed).toHaveBeenLastCalledWith(mockExternalConfig, queryClient);
  expect(mockWagmiProvider).not.toHaveBeenCalled();
});
