"use client";

import {
  IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/social/models/chat/sdk/model";
import { factory, queryClient } from "@sps/shared-frontend-client-api";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import {
  action as findByIdMessageFind,
  type IProps as IFindByIdMessageFindProps,
  type IResult as IFindByIdMessageFindResult,
} from "./find-by-id/message/find";

export type IProps = {
  IFindByIdMessageFindProps: IFindByIdMessageFindProps;
};

export type IResult = {
  IFindByIdMessageFindResult: IFindByIdMessageFindResult;
};

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  findByIdMessageFind,
};
