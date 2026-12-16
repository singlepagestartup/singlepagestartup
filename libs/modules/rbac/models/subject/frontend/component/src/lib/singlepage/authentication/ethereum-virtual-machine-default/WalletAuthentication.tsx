"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button } from "@sps/shared-ui-shadcn";
import { toast } from "sonner";
import { useConfig, useConnection } from "wagmi";
import { disconnect, getConnection, signMessage } from "@wagmi/core";
import type { Address } from "viem";
import { ethereumVirtualMachine } from "@sps/shared-frontend-client-web3";
import { useCookies } from "react-cookie";
import { api as subjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { cn, saturateHeaders } from "@sps/shared-frontend-client-utils";
import { useJwt } from "react-jwt";

let signMessagePopupOpened = false;

export function Component(props: IComponentPropsExtended) {
  return (
    <ethereumVirtualMachine.WalletProvider>
      <AuthenticationForm {...props} />
    </ethereumVirtualMachine.WalletProvider>
  );
}

function AuthenticationForm(props: IComponentPropsExtended) {
  const ConnectWallet = ethereumVirtualMachine.ConnectWalletButton;
  const config = useConfig();
  const [cookies] = useCookies(["rbac.subject.jwt"]);
  const sessionJwt = cookies["rbac.subject.jwt"];
  const [isClient, setIsClient] = useState(false);
  const tokenDecoded = useJwt<{
    exp: number;
    iat: number;
    subject: { id: string };
  }>(sessionJwt);
  const subjectId = tokenDecoded.decodedToken?.subject?.id;

  const issueChallenge = api.authenticationEthereumVirtualMachineNonce({});
  const authenticateEthereumVirtualMachine =
    api.authenticationEthereumVirtualMachine({});
  const logout = api.authenticationLogout({});
  const account = useConnection();
  const { address, status, chainId } = account;
  const connectorUid = account.connector?.uid;

  const submitWalletSignature = useEffectEvent(
    async (address: Address, isCurrentConnection: () => boolean) => {
      if (
        !isCurrentConnection() ||
        signMessagePopupOpened ||
        authenticateEthereumVirtualMachine.status !== "idle"
      ) {
        return;
      }

      try {
        const { message } = await issueChallenge.mutateAsync({
          data: { address, purpose: "authentication", chainId },
        });
        if (!isCurrentConnection() || signMessagePopupOpened) {
          return;
        }

        signMessagePopupOpened = true;
        let signedMessage;
        try {
          signedMessage = await signMessage(config, {
            account: address,
            message,
          });
        } finally {
          signMessagePopupOpened = false;
        }

        if (isCurrentConnection()) {
          authenticateEthereumVirtualMachine.mutate({
            data: {
              message,
              signature: signedMessage,
              address,
            },
          });
        }
      } catch (error) {
        if (isCurrentConnection()) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Unable to sign in with the wallet.",
          );
        }
      }
    },
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsClient(true);
    }
  }, []);

  useEffect(() => {
    if (!sessionJwt || !subjectId || status !== "connected" || !address) {
      return;
    }

    let active = true;

    function isCurrentConnection() {
      const current = getConnection(config);
      return (
        active &&
        current.status === "connected" &&
        current.address === address &&
        current.chainId === chainId &&
        current.connector?.uid === connectorUid
      );
    }

    async function checkWalletIdentity(connectedAddress: Address) {
      try {
        const identities = await subjectsToIdentitiesApi.find({
          params: {
            filters: {
              and: [{ column: "subjectId", method: "eq", value: subjectId }],
            },
          },
          options: {
            headers: saturateHeaders(),
          },
        });

        if (identities?.length === 0 && isCurrentConnection()) {
          await submitWalletSignature(connectedAddress, isCurrentConnection);
        }
      } catch {
        if (isCurrentConnection()) {
          toast.error("Unable to check the wallet identity.");
        }
      }
    }

    if (isCurrentConnection()) {
      void checkWalletIdentity(address);
    }

    return () => {
      active = false;
    };
  }, [address, config, connectorUid, chainId, sessionJwt, status, subjectId]);

  useEffect(() => {
    if (authenticateEthereumVirtualMachine.isError) {
      disconnect(config);
      return;
    }

    if (account.isConnected && !cookies["rbac.subject.jwt"]) {
      logoutAction();
    }
  }, [
    authenticateEthereumVirtualMachine.isError,
    config,
    cookies["rbac.subject.jwt"],
    account.isConnected,
  ]);

  function logoutAction() {
    disconnect(config);
    logout.mutate({
      redirectTo: "/",
    });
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
        <ConnectWallet className="w-full" variant="default" />
      ) : (
        <Button variant="outline" onClick={logoutAction}>
          Logout
        </Button>
      )}
    </div>
  );
}
