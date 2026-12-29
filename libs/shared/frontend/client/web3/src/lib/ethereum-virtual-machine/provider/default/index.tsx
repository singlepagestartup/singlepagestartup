"use client";

import { useContext, type ReactNode } from "react";
import { WagmiContext, WagmiProvider, deserialize, serialize } from "wagmi";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import {
  defaultShouldDehydrateQuery,
  QueryClient,
  QueryClientContext,
} from "@tanstack/react-query";
import type { IComponentProps, IWalletProviderProps } from "./interface";
import { config as defaultConfig } from "../../wagmi-config/default";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1_000 * 60 * 60 * 24, // 24 hours
    },
  },
});

export const persister = createSyncStoragePersister({
  serialize,
  storage: typeof window !== "undefined" ? window.localStorage : undefined,
  deserialize,
});

function WalletQueryClientProvider({ children }: { children?: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.meta?.persist !== false && defaultShouldDehydrateQuery(query),
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}

export function Component(props: IComponentProps) {
  return (
    <WagmiProvider config={props.config}>
      <WalletQueryClientProvider>{props.children}</WalletQueryClientProvider>
    </WagmiProvider>
  );
}

export function WalletProvider({
  children,
  persistQueryClient = false,
}: IWalletProviderProps) {
  const existingConfig = useContext(WagmiContext);
  const existingQueryClient = useContext(QueryClientContext);

  if (existingConfig && existingQueryClient) {
    return children;
  }

  const content =
    existingQueryClient && !persistQueryClient ? (
      children
    ) : (
      <WalletQueryClientProvider>{children}</WalletQueryClientProvider>
    );

  if (existingConfig) {
    return content;
  }

  return <WagmiProvider config={defaultConfig}>{content}</WagmiProvider>;
}
