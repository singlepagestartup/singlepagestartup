import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/social/models/profile/sdk/model";
import {
  action as findByIdChatFind,
  type IFindByIdChatFindProps,
  type IFindByIdChatFindResult,
} from "./chat-find";
import {
  authorFind,
  authorFindCount,
  authorFindById,
  type IAuthorFindProps,
  type IAuthorFindCountProps,
  type IAuthorFindByIdProps,
  type IAuthorFindResult,
  type IAuthorFindCountResult,
  type IAuthorFindByIdResult,
} from "./authors";

export type IProps = {
  IFindByIdChatFindProps: IFindByIdChatFindProps;
  IAuthorFindProps: IAuthorFindProps;
  IAuthorFindCountProps: IAuthorFindCountProps;
  IAuthorFindByIdProps: IAuthorFindByIdProps;
};

export type IResult = {
  IFindByIdChatFindResult: IFindByIdChatFindResult;
  IAuthorFindResult: IAuthorFindResult;
  IAuthorFindCountResult: IAuthorFindCountResult;
  IAuthorFindByIdResult: IAuthorFindByIdResult;
};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary List chats associated with a Social profile through the direct profile API. */
  findByIdChatFind,
  /** @summary List public author profiles with their linked articles or products, filtered by the requested IDs and page cursor. */
  authorFind,
  /** @summary Count public authors matching the selected author, article or product filters. */
  authorFindCount,
  /** @summary Read a public author's display profile and linked content using their Social profile ID. */
  authorFindById,
};
