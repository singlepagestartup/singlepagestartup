import { action as delivery, type IProps as IDeliveryProps } from "./delivery";
import { factory } from "@sps/shared-frontend-server-api";
import {
  type IDeliveryCommand,
  type IDeliveryResult,
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/broadcast/models/channel/sdk/model";
import {
  action as pushMessage,
  type IProps as IPushMessageProps,
  type IResult as IPushMessageResult,
} from "./push-message";
import {
  action as findByIdMessageFind,
  type IProps as IFindByIdMessageFindProps,
  type IResult as IFindByIdMessageFindResult,
} from "./find-by-id/message/find";
import {
  action as messageCreate,
  type IProps as IMessageCreateProps,
  type IResult as IMessageCreateResult,
} from "./message-create";
import {
  action as messageDelete,
  type IProps as IMessageDeleteProps,
  type IResult as IMessageDeleteResult,
} from "./message-delete";

export type IProps = {
  IDeliveryProps: IDeliveryProps<IDeliveryCommand>;
  IPushMessageProps: IPushMessageProps;
  IFindByIdMessageFindProps: IFindByIdMessageFindProps;
  IMessageCreateProps: IMessageCreateProps;
  IMessageDeleteProps: IMessageDeleteProps;
};

export type IResult = {
  IDeliveryResult: IDeliveryResult<IDeliveryCommand>;
  IPushMessageResult: IPushMessageResult;
  IFindByIdMessageFindResult: IFindByIdMessageFindResult;
  IMessageCreateResult: IMessageCreateResult;
  IMessageDeleteResult: IMessageDeleteResult;
};

export const api = {
  delivery,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  pushMessage,
  findByIdMessageFind,
  messageCreate,
  messageDelete,
};
