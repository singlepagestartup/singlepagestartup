"use client";

import React, { useEffect, useState } from "react";
import { IComponentPropsExtended } from "../../interface";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button } from "@sps/shared-ui-shadcn";
import { toast } from "sonner";
import { useConfig, useConnection } from "wagmi";
import { disconnect, getConnection, signMessage } from "@wagmi/core";
import { ethereumVirtualMachine } from "@sps/shared-frontend-client-web3";
import { cn } from "@sps/shared-frontend-client-utils";

let signMessagePopupOpened = false;

export function Component(props: IComponentPropsExtended) {
  return (
    <ethereumVirtualMachine.WalletProvider>
      <IdentityForm {...props} />
    </ethereumVirtualMachine.WalletProvider>
  );
}

function IdentityForm(props: IComponentPropsExtended) {
  const ConnectWallet = ethereumVirtualMachine.ConnectWalletButton;
  const config = useConfig();
  const [isClient, setIsClient] = useState(false);

  const issueChallenge = api.authenticationEthereumVirtualMachineNonce({});
  const authenticateEthereumVirtualMachine = api.identityCreate({});
  const account = useConnection();

  async function onSubmit() {
    const { address, chainId } = account;
    if (
      !address ||
      signMessagePopupOpened ||
      authenticateEthereumVirtualMachine.isPending
    ) {
      return;
    }
    function isCurrentConnection() {
      const current = getConnection(config);
      return (
        current.status === "connected" &&
        current.address === address &&
        current.chainId === chainId &&
        current.connector?.uid === account.connector?.uid
      );
    }

    signMessagePopupOpened = true;
    try {
      const { message } = await issueChallenge.mutateAsync({
        data: { address, purpose: "link", chainId },
      });
      if (!isCurrentConnection()) {
        return;
      }
      const signature = await signMessage(config, {
        account: address,
        message,
      });
      if (isCurrentConnection()) {
        authenticateEthereumVirtualMachine.mutate({
          id: props.data.id,
          data: {
            provider: "ethereum-virtual-machine",
            signature,
            address,
            message,
          },
        });
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to link the wallet.",
      );
    } finally {
      signMessagePopupOpened = false;
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsClient(true);
    }
  }, []);

  useEffect(() => {
    if (authenticateEthereumVirtualMachine.isError && account.isConnected) {
      disconnect(config);
      return;
    }
  }, [authenticateEthereumVirtualMachine.isError, account.isConnected, config]);

  function logoutAction() {
    disconnect(config);
  }

  if (!isClient) {
    return null;
  }

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      {!account.isConnected ? (
        <ConnectWallet className="w-full lg:w-fit" variant="default" />
      ) : (
        <>
          <Button variant="primary" onClick={onSubmit}>
            Attach {account.address}
          </Button>
          <Button variant="outline" onClick={logoutAction}>
            Logout
          </Button>
        </>
      )}
    </div>
  );
}
