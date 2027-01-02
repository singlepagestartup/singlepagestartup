import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/social/models/chat/sdk/model";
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
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary List messages linked to a Social chat through the direct chat API. */
  findByIdMessageFind,
};
