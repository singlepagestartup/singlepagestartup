"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/file-storage/models/file/sdk/server";
import { clientHost } from "@sps/file-storage/models/file/sdk/model";

export type IProps = IServerProps["IPublicationContentProps"];
export type IResult = IServerResult["IPublicationContentResult"];
export function action(props: IProps): Promise<IResult> {
  return api.publicationContent({
    ...props,
    host: props.host || clientHost,
  });
}
