"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { IComponentPropsExtended } from "./interface";
import { z } from "zod";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Form } from "@sps/shared-ui-shadcn";
import { toast } from "sonner";
import { useConfig, useConnection } from "wagmi";
import { disconnect, getConnection, signMessage } from "@wagmi/core";
import type { Address } from "viem";
import { ethereumVirtualMachine } from "@sps/shared-frontend-client-web3";
import { useCookies } from "react-cookie";
import { api as subjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { cn, saturateHeaders } from "@sps/shared-frontend-client-utils";
import { useJwt } from "react-jwt";

const formSchema = z.object({
  message: z.string().min(8),
});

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

  const authenticateEthereumVirtualMachine =
    api.authenticationEthereumVirtualMachine({});
  const logout = api.authenticationLogout({});
  const account = useConnection();
  const { address, status } = account;
  const connectorUid = account.connector?.uid;

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      message: Date.now().toString(),
    },
  });
  const { handleSubmit } = form;

  const submitWalletSignature = useEffectEvent(
    async (
      data: z.infer<typeof formSchema>,
      address: Address,
      isCurrentConnection: () => boolean,
    ) => {
      if (
        !isCurrentConnection() ||
        signMessagePopupOpened ||
        authenticateEthereumVirtualMachine.status !== "idle"
      ) {
        return;
      }

      signMessagePopupOpened = true;

      try {
        const signedMessage = await signMessage(config, {
          account: address,
          message: data.message,
        });

        if (isCurrentConnection()) {
          authenticateEthereumVirtualMachine.mutate({
            data: {
              message: data.message,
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
      } finally {
        signMessagePopupOpened = false;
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
          await handleSubmit((data) =>
            submitWalletSignature(data, connectedAddress, isCurrentConnection),
          )();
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
  }, [
    address,
    config,
    connectorUid,
    handleSubmit,
    sessionJwt,
    status,
    subjectId,
  ]);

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
      <Form {...form}>
        {!account.isConnected ? (
          <ConnectWallet className="w-full" variant="default" />
        ) : (
          <Button variant="outline" onClick={logoutAction}>
            Logout
          </Button>
        )}
      </Form>
    </div>
  );
}
