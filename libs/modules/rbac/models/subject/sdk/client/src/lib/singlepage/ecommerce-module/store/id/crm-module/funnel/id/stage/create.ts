"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeCreateFunnelStagePath } from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../../../../utils";
import { saveFunnel } from "../../utils";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
    storeCreateFunnelStagePath,
    saveFunnel,
  );
}
