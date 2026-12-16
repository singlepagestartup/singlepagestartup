"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultError,
  useMutation,
  UseMutationOptions,
} from "@tanstack/react-query";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IProps {
  reactQueryOptions?: Partial<
    UseMutationOptions<
      IResult,
      DefaultError,
      IParentProps["IAuthenticationEthereumVirtualMachineNonceProps"]
    >
  >;
}

export type IResult =
  IParentResult["IAuthenticationEthereumVirtualMachineNonceResult"];

export function action(props: IProps) {
  return useMutation<
    IResult,
    DefaultError,
    IParentProps["IAuthenticationEthereumVirtualMachineNonceProps"]
  >({
    mutationKey: [`${route}/authentication/ethereum-virtual-machine/nonce`],
    mutationFn: (input) =>
      api.authenticationEthereumVirtualMachineNonce({
        ...input,
        options: {
          ...input.options,
          headers: saturateHeaders(input.options?.headers),
        },
        host: clientHost,
      }),
    gcTime: 0,
    retry: false,
    ...props?.reactQueryOptions,
  });
}
