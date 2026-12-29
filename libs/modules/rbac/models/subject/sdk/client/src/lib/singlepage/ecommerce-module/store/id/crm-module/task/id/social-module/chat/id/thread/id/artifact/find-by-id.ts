"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { clientHost } from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdProps"];

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdResult"];

export function action(props: IProps) {
  return api.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById(
    {
      ...props,
      host: clientHost,
      options: {
        ...props.options,
        headers: saturateHeaders(props.options?.headers),
      },
    },
  );
}
