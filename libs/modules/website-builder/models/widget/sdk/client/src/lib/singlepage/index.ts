"use client";

import {
  IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/website-builder/models/widget/sdk/model";
import { factory, queryClient } from "@sps/shared-frontend-client-api";
import { usePublicationMaterials } from "./publication-materials";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const api = {
  publicationMaterials: usePublicationMaterials,
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
};
